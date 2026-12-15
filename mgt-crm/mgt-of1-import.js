/* =====================================================================
   MGT CRM V4.6.9_OF1 — MODULE OFFRES : IMPORT D'UNE OFFRE (PDF, SCAN, WORD)
   - « Importer une offre (PDF / Word) » : crée une offre ; « Mettre à jour depuis un PDF » (fenêtre Modifier l'offre) :
     comparaison ligne par ligne, rien n'est appliqué sans case cochée.
   - Lecture : texte du PDF (pdf.js), OCR pour un scan, contenu XML pour un .docx (MGT_OF_PARSE / MGT_OF_DOCX).
   - Règles (validées le 21/11/2026) : prix de l'offre repris tels quels ; écart avec le prix catalogue du Listing AFFICHÉ
     seulement ; prix d'achat JAMAIS modifié (repris du Listing pour la marge prévisionnelle interne, comme une ligne saisie) ;
     client trouvé / à créer / à choisir (E) ; référence = n° du PDF, mise à jour proposée si elle existe (F) ; machine = rubrique
     principale (G) ; une ligne absente du PDF n'est retirée que si elle est cochée (H) ; offre FOURNISSEUR (adressée à MGT) :
     prix de vente = prix de vente du Listing, sinon « à compléter », et le PDF fournisseur n'est PAS joint.
   - Écriture : même chemin que le module (dbGet → dm.updateClient → SyncManager.queueEvent), lignes normalisées par
     MGT_LINES, historique de l'offre. Aucun appel direct à Supabase.
   ===================================================================== */
(function(){
'use strict';
if(typeof dm==='undefined'||!window.MGT_LINES||!window.MGT_OF_PARSE||!window.MGT_OF_DOCX){console.error('[OFFRES OF1] dépendances absentes');return;}
var LN=window.MGT_LINES, VERSION='V4.6.9_OF2';
var LIBS={}; /* GTM : bibliothèques servies par le site (vendor/) */
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function can(mod,a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN(mod,a);}catch(e){return true;}}
function canPrixInterne(){return window.MGT_A3_PA===true;}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(333,e)}}
function n2(v){return v==null||v===''||!Number.isFinite(+v)?'—':(+v).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});}
function numIn(v){if(v===''||v==null)return null;var n=Number(String(v).replace(/\s| | /g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function nrm(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/\b(S\.?\s?A\.?\s?R\.?\s?L\.?|S\.?\s?U\.?\s?A\.?\s?R\.?\s?L\.?|S\.?\s?A\.?|S\.?\s?P\.?\s?A\.?|STE|SOCIETE|STE\.)\b/g,' ').replace(/[^A-Z0-9]+/g,' ').trim();}
/* CLIENTS est une variable globale du CRM (let), pas une propriété de window */
function clients(){try{return Array.isArray(CLIENTS)?CLIENTS:[];}catch(e){return window.CLIENTS||[];}}
function cname(c){return String((c&&c[fields.name])||'Sans nom');}
function offersOf(c){return Array.isArray(c&&c.Offres)?c.Offres:[];}
function fr(d){return /^\d{4}-\d{2}-\d{2}/.test(d||'')?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):(d||'');}
function refresh(){['renderOffresModule','renderOffersModule'].forEach(function(n){try{if(typeof window[n]==='function')window[n]();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(334,e)}});try{if(typeof window.render==='function')window.render();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(335,e)}}

/* ---------- lecture (mêmes bibliothèques et réglages que le module Achats) ---------- */
var _pdfjs=null,_ocr=null;
async function chargerPdfjs(){if(_pdfjs)return _pdfjs;_pdfjs=await window.GTM_PDFJS();return _pdfjs;} /* GTM : pdf.js du site */
function chargerScript(src){return new Promise(function(res,rej){var s=document.createElement('script');s.src=src;s.onload=res;s.onerror=function(){rej(new Error('Chargement impossible : '+src));};document.head.appendChild(s);});}
async function chargerOcr(etat){if(_ocr)return _ocr;_ocr=await window.GTM_OCR(etat);return _ocr;} /* GTM : OCR du site */
async function lirePdf(buf,etat,annule){etat('Lecture du PDF…');var pj=await chargerPdfjs(),doc=await pj.getDocument({data:new Uint8Array(buf.slice(0)),isEvalSupported:false}).promise,pages=[],nbTxt=0;
  for(var i=1;i<=doc.numPages;i++){var pg=await doc.getPage(i),vp=pg.getViewport({scale:1}),tc=await pg.getTextContent(),nz=vp.width>0&&(vp.width<450||vp.width>800)?612/vp.width:1;
    var it=tc.items.filter(function(t){return t.str&&t.str.trim();}).map(function(t){return {s:t.str,x:t.transform[4]*nz,y:(vp.height-t.transform[5])*nz,w:t.width*nz,h:(Math.abs(t.transform[3])||t.height)*nz};});nbTxt+=it.length;pages.push({items:it,pg:pg,vp:vp});}
  if(nbTxt>=20*doc.numPages)return {pages:pages,methode:'texte'};
  var w=await chargerOcr(etat),out=[];
  for(var j=0;j<pages.length;j++){if(annule())throw new Error('Lecture annulée.');etat('OCR de la page '+(j+1)+' / '+pages.length+'… (plus lent sur téléphone)');var p=pages[j],sc=Math.min(Math.max(300/72,2480/p.vp.width),6000/p.vp.width),cv=document.createElement('canvas'),v2=p.pg.getViewport({scale:sc});cv.width=v2.width;cv.height=v2.height;
    await p.pg.render({canvasContext:cv.getContext('2d'),viewport:v2}).promise;var r=await w.recognize(cv,{},{blocks:true}),words=[],ang=[];
    (r.data.blocks||[]).forEach(function(b){b.paragraphs.forEach(function(pa){pa.lines.forEach(function(l){var bl=l.baseline;if(bl&&bl.x1-bl.x0>200)ang.push(Math.atan2(bl.y1-bl.y0,bl.x1-bl.x0));l.words.forEach(function(x){words.push(x);});});});});
    ang.sort(function(a,b){return a-b;});var t=ang.length?-ang[Math.floor(ang.length/2)]:0,cs=Math.cos(t),sn=Math.sin(t),k=(p.vp.width>0?612/p.vp.width:1)/sc;
    out.push({items:words.filter(function(x){return x.confidence>20;}).map(function(x){var cx=x.bbox.x0,cy=(x.bbox.y0+x.bbox.y1)/2;return {s:x.text,x:(cx*cs-cy*sn)*k,y:(cx*sn+cy*cs)*k,w:(x.bbox.x1-x.bbox.x0)*k,h:(x.bbox.y1-x.bbox.y0)*k};})});}
  return {pages:out,methode:'ocr'};}
async function unzip(buf){var u=new Uint8Array(buf),dv=new DataView(buf),out={},e=-1;
  for(var i=u.length-22;i>=Math.max(0,u.length-65557);i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break;}}
  if(e<0)throw new Error('Fichier Word non reconnu (.docx attendu).');
  var n=dv.getUint16(e+10,true),off=dv.getUint32(e+16,true),td=new TextDecoder();
  for(var k=0;k<n;k++){var m=dv.getUint16(off+10,true),cs=dv.getUint32(off+20,true),fl=dv.getUint16(off+28,true),xl=dv.getUint16(off+30,true),cl=dv.getUint16(off+32,true),lo=dv.getUint32(off+42,true);
    var name=td.decode(u.subarray(off+46,off+46+fl));off+=46+fl+xl+cl;if(name!=='word/document.xml')continue;
    var ln=dv.getUint16(lo+26,true),lx=dv.getUint16(lo+28,true),data=u.subarray(lo+30+ln+lx,lo+30+ln+lx+cs);
    if(m===0)return td.decode(data);if(typeof DecompressionStream==='undefined')throw new Error('Navigateur trop ancien pour lire ce fichier.');
    return td.decode(new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));}
  throw new Error('Document Word sans contenu lisible (word/document.xml absent).');}
function fichierDataUrl(file){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(String(r.result||''));};r.onerror=rej;r.readAsDataURL(file);});}

/* ---------- Listing : référence exacte, puis variantes de lecture (O/0, casse) ---------- */
async function listing(ref){var vs=[ref,ref.replace(/O(?=\d)/g,'0'),ref.replace(/0(?=[A-Z])/g,'O')].filter(function(v,i,a){return v&&a.indexOf(v)===i;});
  for(var i=0;i<vs.length;i++){var a=[];try{a=await dm.listingFindByReference(vs[i]);}catch(e){a=[];}if(a&&a.length===1){var s=null;try{s=await dm.listingSnapshot(a[0].id);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(336,e)}return s?Object.assign(s,{variante:vs[i]!==ref?vs[i]:null}):null;}if(a&&a.length>1){var ch=[];for(var j=0;j<a.length;j++){try{var sj=await dm.listingSnapshot(a[j].id);if(sj)ch.push(sj);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(337,e)}}return {multiple:a.length,choix:ch};}}
  return null;}

/* ---------- fenêtre ---------- */
var M=document.createElement('div');M.id='ofImp';M.className='ofImp';M.hidden=true;M.setAttribute('role','dialog');M.setAttribute('aria-modal','true');M.setAttribute('aria-labelledby','ofImpT');
M.innerHTML='<div class="ofImpBox"><div class="ofImpH"><div><div class="ofImpEy">Module offres · import</div><h2 id="ofImpT">Importer une offre</h2></div><button type="button" class="ofB" data-of="close" aria-label="Fermer">Fermer</button></div><div class="ofImpB" id="ofImpB"></div><div class="ofImpF" id="ofImpF"></div></div>';
document.body.appendChild(M);
var S=null,lastFocus=null;
function ouvrir(titre,body,foot){if(M.hidden)lastFocus=document.activeElement;$('ofImpT').textContent=titre;$('ofImpB').innerHTML=body;$('ofImpF').innerHTML=foot||'';M.hidden=false;document.body.classList.add('ofImpOpen');}
function fermer(force){if(M.hidden)return;if(!force&&S&&S.dirty){var S_=S;MGT_DLG.confirmer('Fermer sans enregistrer ?').then(function(ok){if(ok&&S===S_)fermer(true);});return;}if(S)S.annule=true;M.hidden=true;document.body.classList.remove('ofImpOpen');S=null;try{if(lastFocus&&document.contains(lastFocus))lastFocus.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(338,e)}}
function etat(t){$('ofImpB').innerHTML='<p class="ofEtat" role="status" aria-live="polite"><span class="ofSpin" aria-hidden="true"></span>'+esc(t)+'</p>'+(S&&S.file?'<p class="ofNote">'+esc(S.file.name)+' — le fichier reste dans le navigateur.</p>':'');}
function choisirFichier(cb){var inp=document.createElement('input');inp.type='file';inp.accept='application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';inp.style.display='none';document.body.appendChild(inp);
  inp.onchange=function(){var f=inp.files&&inp.files[0];inp.remove();if(f)cb(f);};inp.click();}

/* lecture d'un fichier (PDF ou Word) puis rapprochement Listing de chaque ligne */
async function lire(file){
  var buf=await file.arrayBuffer(),t0=Date.now(),res,methode;
  if(/\.docx$/i.test(file.name)||/wordprocessingml/.test(file.type)){etat('Lecture du document Word…');res=MGT_OF_DOCX.analyser(await unzip(buf));methode='word';}
  else{if(file.size>40*1024*1024)throw new Error('Fichier trop volumineux.');var L=await lirePdf(buf,etat,function(){return !S||S.annule;});res=MGT_OF_PARSE.analyser(L.pages);methode=L.methode;if(L.methode==='ocr'&&S)S.pagesOcr=L.pages.map(function(pg){return {items:pg.items};});}
  res.methode=methode;res.duree=Date.now()-t0;etat('Rapprochement avec le Listing…');
  var four=!!res.offre_fournisseur,ids={};
  for(var i=0;i<res.lignes.length;i++){var l=res.lignes[i],s=await listing(l.article);if(!S||S.annule)throw new Error('Lecture annulée.');
    var pv=four?(s&&!s.multiple&&s.prixVente!=null?+s.prixVente:null):l.prix,av=[];
    /* motif précis seulement (valeur déduite, référence corrigée) ; « colonnes déduites » (scan sans en-tête lisible) est signalé une fois dans le bandeau */
    if(l.motif)av.push(l.motif);if(l.lu&&l.lu!==l.article)av.push('référence lue « '+l.lu+' », corrigée');if(four&&pv==null)av.push('prix de vente à compléter');if(s&&s.multiple)av.push('plusieurs articles du Listing portent cette référence : choisissez-le');
    l._i=i;l.lst=s&&!s.multiple?s:null;l.lstMultiple=!!(s&&s.multiple);l.lstChoix=s&&s.multiple?s.choix:null;l.sel=!(l.qte==null&&l.prix==null&&l.montant==null);
    l.q=l.qte;l.pv=pv;l.rem=four?0:(l.remise||0);l.av=av;l.desig=(l.designation||l.description||(l.lst&&l.lst.designation)||'').split('\n')[0].trim();}
  return res;}

/* ---------- 1) CRÉATION ---------- */
function clientsTries(){return clients().slice().sort(function(a,b){return cname(a).localeCompare(cname(b),'fr');});}
function trouverClient(nom){if(!nom)return {etat:'absent'};var k=nrm(nom),C=clients(),ex=C.filter(function(c){return nrm(cname(c))===k;});if(ex.length===1)return {etat:'trouve',c:ex[0]};
  var app=k.length>=4?C.filter(function(c){var n=nrm(cname(c));return n.length>=4&&(n.indexOf(k)>=0||k.indexOf(n)>=0);}):[];if(app.length===1)return {etat:'proche',c:app[0]};return {etat:'absent'};}
/* OF2 : marque absente du texte (logo en image) : déduite des articles reconnus dans le Listing si au moins 80 % portent la même marque */
function marqueListing(res){var n=0,c={};res.lignes.forEach(function(l){var m=l.lst&&String(l.lst.marque||'').trim().toUpperCase();if(m){n++;c[m]=(c[m]||0)+1;}});var best='',bv=0;Object.keys(c).forEach(function(k){if(c[k]>bv){bv=c[k];best=k;}});
  return n&&bv/n>=0.8&&offerMarqueOptions.indexOf(best)>0?best:'';}
function machineDe(res){var inc=res.lignes.filter(function(l){return l.sel;});if(res.rubriques.length){var best=null,bv=-1;res.rubriques.forEach(function(r){var v=inc.filter(function(l){return l.pos===r.n;}).reduce(function(a,l){return a+(l.q||0)*(l.pv||0)*(1-(l.rem||0)/100);},0);if(v>bv){bv=v;best=r;}});if(best&&best.titre)return best.titre;}
  var top=inc.slice().sort(function(a,b){return (b.q||0)*(b.pv||0)-(a.q||0)*(a.pv||0);})[0];return top?top.desig:'';}
async function demarrer(file,cible){S={mode:cible?'maj':'creation',file:file,cible:cible,dirty:false,annule:false};
  ouvrir(cible?'Mettre à jour l’offre depuis un PDF':'Importer une offre (PDF / Word)','','<button type="button" class="ofB" data-of="close">Annuler</button>');
  try{var res=await lire(file);if(!S)return;S.res=res;S.dirty=true;if(!res.lignes.length)throw new Error('Aucune ligne d’offre n’a été reconnue dans ce document.'+(res.methode==='ocr'?' (document scanné : lecture par OCR)':''));
    if(S.mode==='maj')afficherComparaison();else{var m=res.offre_fournisseur?{etat:'fournisseur'}:trouverClient(res.client);S.cli=m;S.cid=m.c?String(m.c[fields.id]):'';S.choixCli=m.c?'existant':(can('clients','create')&&res.client?'creer':'existant');
      S.f={ref:res.offre_fournisseur?'':(res.numero||''),marque:offerMarqueOptions.indexOf(res.emetteur)>=0?res.emetteur:(res.marqueListing=marqueListing(res)),date:res.date||'',echeance:res.validite||'',machine:machineDe(res),type:res.rubriques.length?'Machine':'',note:'Importée depuis '+file.name+(res.numero?' (document n° '+res.numero+(res.offre_fournisseur?', offre du fournisseur '+(res.emetteur||'')+' à MGT':'')+')':'')};
      afficherCreation();}}
  catch(e){if(!S||S.annule)return;ouvrir('Import impossible','<p class="ofErr" role="alert">'+esc(e&&e.message||e)+'</p>','<button type="button" class="ofB" data-of="close">Fermer</button>');S.dirty=false;}}
function bandeau(res){var c=res.controles||{},L=res.lignes,nOk=(c.lignes||[]).filter(function(x){return x.ok;}).length,conn=L.filter(function(l){return l.lst;}).length,ec=L.filter(function(l){return ecart(l)!=null&&Math.abs(ecart(l))>=0.05;}).length,av=L.filter(function(l){return l.av.length;}).length;
  var meth={texte:'texte du PDF',ocr:'OCR (document scanné) — à relire attentivement',word:'document Word'}[res.methode]||res.methode;
  return '<div class="ofBand"><div class="ofB1"><b>Lu :</b> '+(res.offre_fournisseur?'<span class="ofTag ofTagF">offre fournisseur adressée à MGT</span> ':'')+'n° <b>'+esc(res.numero||'?')+'</b> · émetteur '+esc(res.emetteur||(res.marqueListing?res.marqueListing+' (déduit du Listing)':'?'))+(res.client?' · destinataire « '+esc(res.client)+' »':'')+' · du '+esc(fr(res.date)||'?')+(res.validite?' · validité '+esc(fr(res.validite))+(res.validite_calculee?' (calculée : '+esc(res.validite_calculee)+')':''):'')+' · '+L.length+' ligne(s)'+(res.rubriques.length?' · '+res.rubriques.length+' rubrique(s)':'')+' · lecture : '+esc(meth)+'</div>'
   +'<div class="ofB2"><b>Contrôles :</b> <span class="ofTag '+(nOk===L.length?'ofOk':'ofAv')+'">'+nOk+' / '+L.length+' lignes : quantité × prix = montant</span>'+(c.total?' <span class="ofTag '+(c.total.ok?'ofOk':'ofAv')+'">somme des lignes '+n2(c.total.somme)+(c.total.ok?' = ':' ≠ ')+'total imprimé '+n2(c.total.total)+'</span>':' <span class="ofTag ofGr">aucun total imprimé contrôlable</span>')+(res.rubriques.filter(function(r){return r.ok===false;}).length?' <span class="ofTag ofAv">sous-total de rubrique différent</span>':'')+'</div>'
   +'<div class="ofB3"><b>Listing :</b> <span class="ofTag ofOk">'+conn+' référence(s) connue(s)</span>'+(L.length-conn?' <span class="ofTag ofKo">'+(L.length-conn)+' inconnue(s)</span>':'')+(ec?' <span class="ofTag ofIn">'+ec+' écart(s) avec le catalogue — information, rien n’est modifié</span>':'')+(av?' <span class="ofTag ofAv">'+av+' ligne(s) à vérifier</span>':'')+'</div>'
   +((res.alertes||[]).length?'<ul class="ofAl">'+res.alertes.map(function(a){return '<li>'+esc(a)+'</li>';}).join('')+'</ul>':'')+'</div>';}
function ecart(l){var c=l.lst&&(l.lst.prixVente!=null?+l.lst.prixVente:(l.lst.prixCatalogue!=null?+l.lst.prixCatalogue:null));if(!c||l.pv==null||S.res.offre_fournisseur)return null;return Math.round((l.pv/c-1)*1000)/10;}
function etatLigne(l){var b=[];b.push(l.lst?'<span class="ofTag ofOk">Listing ✓'+(l.lst.variante?' ('+esc(l.lst.variante)+')':'')+'</span>':l.lstMultiple?'<label class="ofChx"><span class="ofSr">Article du Listing pour '+esc(l.article)+'</span><select data-oflst="'+l._i+'"><option value="">Article du Listing ?</option>'+(l.lstChoix||[]).map(function(c,k){return '<option value="'+k+'">'+esc(c.reference+' — '+(c.designation||'')+' — '+n2(c.prixVente))+'</option>';}).join('')+'</select></label>':'<span class="ofTag ofKo">Inconnu du Listing</span>');
  l.av.forEach(function(a){b.push('<span class="ofTag ofAv">À vérifier : '+esc(a)+'</span>');});return b.join(' ');}
function lignesHtml(res,mode){var four=res.offre_fournisseur,P=canPrixInterne(),rub={};res.rubriques.forEach(function(r){rub[r.n]=r;});var cur=null,h='';
  h+='<div class="ofTw"><table class="ofT" id="ofImpLignes"><thead><tr><th><span class="ofSr">Importer</span>✓</th><th>Réf.</th><th>Désignation</th><th class="n">Qté</th><th class="n">'+(four?'Prix de vente (Listing)':'Prix offre')+'</th><th class="n">Remise %</th><th class="n">Montant</th>'+(four?(P?'<th class="n">Prix fournisseur (interne)</th>':''):'<th class="n">Prix catalogue</th><th>Écart</th>')+'<th>État</th></tr></thead><tbody>';
  res.lignes.forEach(function(l){if(l.pos&&l.pos!==cur){cur=l.pos;var r=rub[cur];h+='<tr class="ofPos"><td colspan="'+(four?(P?9:8):10)+'">POS '+cur+(r&&r.titre?' — '+esc(r.titre):'')+(r&&r.sous_total!=null?' · sous-total imprimé '+n2(r.sous_total):'')+(r&&r.ok===false?' <span class="ofTag ofKo">somme des lignes lues '+n2(r.somme)+' ≠ sous-total : ligne(s) manquante(s) ou mal lue(s) ?</span>':'')+'</td></tr>';}
    var m=l.q!=null&&l.pv!=null?Math.round(l.q*l.pv*(1-(l.rem||0)/100)*100)/100:null,e=ecart(l);
    h+='<tr data-ofl="'+l._i+'"'+(l.sel?'':' class="ofOff"')+'><td><input type="checkbox" data-ofs="'+l._i+'"'+(l.sel?' checked':'')+' aria-label="Importer la ligne '+esc(l.article)+'"></td><td class="b">'+esc(l.article)+'</td><td class="ofD">'+esc(l.desig)+'</td>'
     +'<td class="n"><input class="ofN" inputmode="decimal" data-off="q" data-ofi="'+l._i+'" value="'+(l.q==null?'':esc(String(l.q).replace('.',',')))+'" aria-label="Quantité '+esc(l.article)+'"></td>'
     +'<td class="n"><input class="ofN" inputmode="decimal" data-off="pv" data-ofi="'+l._i+'" value="'+(l.pv==null?'':esc(String(l.pv).replace('.',',')))+'" aria-label="Prix '+esc(l.article)+'"'+(l.pv==null?' placeholder="à compléter"':'')+'></td>'
     +'<td class="n"><input class="ofN ofNs" inputmode="decimal" data-off="rem" data-ofi="'+l._i+'" value="'+(l.rem?esc(String(l.rem).replace('.',',')):'')+'" aria-label="Remise '+esc(l.article)+'"></td>'
     +'<td class="n b" data-ofm="'+l._i+'">'+n2(m)+'</td>'
     +(four?(P?'<td class="n">'+n2(l.prix)+'</td>':''):'<td class="n">'+n2(l.lst?(l.lst.prixVente!=null?l.lst.prixVente:l.lst.prixCatalogue):null)+'</td><td>'+(e==null?'':'<span class="ofTag ofIn">'+(e>0?'+':'')+String(e).replace('.',',')+' %</span>')+'</td>')
     +'<td class="ofE">'+etatLigne(l)+'</td></tr>';});
  return h+'</tbody></table></div>';}
function totalSel(){return Math.round(S.res.lignes.filter(function(l){return l.sel;}).reduce(function(a,l){return a+(l.q||0)*(l.pv||0)*(1-(l.rem||0)/100);},0)*100)/100;}
function afficherCreation(){var res=S.res,f=S.f,four=res.offre_fournisseur,C=clientsTries(),cc=can('clients','create');
  var opt=function(sel){return '<option value="">— Choisir un client —</option>'+C.map(function(c){var id=String(c[fields.id]);return '<option value="'+esc(id)+'"'+(id===sel?' selected':'')+'>'+esc(cname(c))+'</option>';}).join('');};
  var cli='';
  if(four)cli='<div class="ofCli ofCliF"><b>Offre fournisseur :</b> ce document est adressé à MGT. Choisissez le client final de l’offre. Les prix du fournisseur ne sont pas repris : chaque ligne prend le <b>prix de vente du Listing</b> (sinon « à compléter »), et le PDF fournisseur n’est <b>pas joint</b> à l’offre.<label class="ofF"><span>Client de l’offre</span><select id="ofCliSel">'+opt(S.cid)+'</select></label></div>';
  else if(S.cli.etat==='trouve')cli='<div class="ofCli"><label class="ofF"><span>Client (lu : « '+esc(res.client)+' » — trouvé dans le CRM)</span><select id="ofCliSel">'+opt(S.cid)+'</select></label></div>';
  else cli='<div class="ofCli"><p><b>Client lu : « '+esc(res.client||'?')+' »</b> — '+(S.cli.etat==='proche'?'nom proche trouvé : « '+esc(cname(S.cli.c))+' » (vérifiez).':'non trouvé dans le CRM.')+'</p>'
    +(cc&&res.client?'<label class="ofR"><input type="radio" name="ofCliMode" value="creer"'+(S.choixCli==='creer'?' checked':'')+'> Créer le client « '+esc(res.client)+' »</label>':'')
    +'<label class="ofR"><input type="radio" name="ofCliMode" value="existant"'+(S.choixCli==='existant'?' checked':'')+'> Choisir un client existant</label><label class="ofF"'+(S.choixCli==='existant'?'':' hidden')+' id="ofCliSelL"><span>Client existant</span><select id="ofCliSel">'+opt(S.cid)+'</select></label>'+(!cc?'<p class="ofNote">Création de client non autorisée pour votre profil.</p>':'')+'</div>';
  var ty=['Machine','Piece','Service'];try{if(Array.isArray(offerTypeOptions)&&offerTypeOptions.length)ty=offerTypeOptions.slice();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(339,e)}
  var tyo='<option value=""'+(f.type?'':' selected')+'>—</option>'+ty.map(function(t){return '<option value="'+esc(t)+'"'+(t===f.type?' selected':'')+'>'+esc(t)+'</option>';}).join('');
  var mq=offerMarqueOptions.map(function(m){return '<option value="'+esc(m)+'"'+(m===f.marque?' selected':'')+'>'+esc(m||'—')+'</option>';}).join('');
  var b=bandeau(res)+cli+'<div class="ofG"><label class="ofF"><span>Référence de l’offre</span><input id="ofRef" value="'+esc(f.ref)+'" maxlength="60"'+(four?' placeholder="Référence MGT de l’offre"':'')+'></label>'
   +'<label class="ofF"><span>Type d’offre</span><select id="ofType">'+tyo+'</select></label><label class="ofF"><span>Marque</span><select id="ofMarque">'+mq+'</select></label><label class="ofF"><span>Date d’envoi</span><input id="ofDate" type="date" value="'+esc(f.date)+'"></label>'
   +'<label class="ofF"><span>Échéance / validité</span><input id="ofEch" type="date" value="'+esc(f.echeance)+'"></label><label class="ofF ofF2"><span>Machine / désignation</span><input id="ofMachine" value="'+esc(f.machine)+'" maxlength="200"></label>'
   +'<label class="ofF ofF2"><span>Note</span><input id="ofNoteI" value="'+esc(f.note)+'" maxlength="400"></label></div><div id="ofDup"></div>'+lignesHtml(res)
   +(res.rubriques.length?'<p class="ofNote">Les '+res.rubriques.length+' rubriques sont enregistrées comme POS de l’offre : elles s’affichent (aperçu, documents, modification) pour une offre de type « Machine ».</p>':'')+'<p class="ofTot">Total HT des lignes cochées : <b id="ofTotV">'+n2(totalSel())+'</b> EUR</p><p class="ofNote">Les prix d’achat ne sont jamais modifiés : chaque ligne reprend le prix d’achat du Listing (marge prévisionnelle interne, jamais montrée au client). '+(four?'Le PDF fournisseur n’est pas joint.':(res.methode==='word'?'Le document Word n’est pas joint (le champ PDF de l’offre accepte un PDF).':'Le PDF est joint à l’offre (8 Mo au plus).'))+'</p><p class="ofErr" id="ofErr" role="alert"></p>';
  ouvrir('Importer une offre — '+S.file.name,b,'<button type="button" class="ofB ofPri" data-of="creer">Créer l’offre</button><button type="button" class="ofB" data-of="close">Annuler</button>');verifDoublon();}
function cidChoisi(){return S.res.offre_fournisseur||S.choixCli==='existant'||S.cli.etat==='trouve'?(($('ofCliSel')||{}).value||''):'';}
function verifDoublon(){var el=$('ofDup');if(!el||S.mode!=='creation')return;var cid=cidChoisi(),ref=(($('ofRef')||{}).value||'').trim(),c=cid&&clients().find(function(x){return String(x[fields.id])===cid;});
  var k=c?offersOf(c).findIndex(function(o){return o&&String(o.offerId||'').trim()===ref;}):-1;S.dup=k>=0?{cid:cid,index:k}:null;
  el.innerHTML=k>=0?'<div class="ofBanner ofAvB" role="status">L’offre <b>'+esc(ref)+'</b> existe déjà chez ce client. <button type="button" class="ofB" data-of="versmaj">Comparer et mettre à jour cette offre</button></div>':'';}
function validerSel(){var inc=S.res.lignes.filter(function(l){return l.sel;});if(!inc.length)return ['Aucune ligne cochée.'];
  var e=LN.validateLines(inc.map(function(l){return {reference:l.article,designation:l.desig||l.article,quantite:l.q,prixVente:l.pv,remise:l.rem,prixAchat:l.lst?l.lst.prixAchat:null};}));return e;}
function ligneCrm(l,doc){var s=l.lst;return {source:'IMPORT_PDF',articleId:s?s.articleId:null,reference:l.article,designation:(l.desig||(s&&s.designation)||l.article),marque:s?(s.marque||''):'',quantite:l.q,prixVente:l.pv,remise:l.rem||0,
  prixAchat:s&&s.prixAchat!=null?s.prixAchat:null,prixVenteCatalogue:s&&s.prixVente!=null?s.prixVente:null,prixAchatCatalogue:s&&s.prixAchat!=null?s.prixAchat:null,prixHistoriqueId:s?s.prixHistoriqueId:null,categorie:s?(s.categorie||''):'',pos:l.pos,ajoutePar:who(),
  origine:{type:'import_pdf',document:doc.numero||'',fichier:doc.fichier,lecture:doc.methode,prix_document:l.prix==null?null:l.prix,remise_document:l.remise==null?null:l.remise,montant_document:l.montant==null?null:l.montant,offre_fournisseur:!!doc.four,incertain:!!l.av.length||undefined}};}
function positionsDe(lignes){var used={};lignes.forEach(function(l){if(l.pos)used[l.pos]=1;});var R=S.res.rubriques.filter(function(r){return used[r.n];});if(R.length<2)return {map:null,pos:null};var map={};R.forEach(function(r,i){map[r.n]=i+1;});return {map:map,pos:R.map(function(r,i){return {n:i+1,titre:String(r.titre||'').trim()};})};}
async function creer(btn){var err=$('ofErr');err.textContent='';var res=S.res,four=res.offre_fournisseur;
  if(!can('offres','create')){err.textContent='Création d’offre non autorisée pour votre profil.';return;}
  var mode=four?'existant':S.cli.etat==='trouve'?'existant':S.choixCli,cid=mode==='existant'?(($('ofCliSel')||{}).value||''):'';
  var ref=$('ofRef').value.trim(),date=$('ofDate').value;if(mode==='existant'&&!cid){err.textContent='Choisissez le client de l’offre.';return;}if(!ref){err.textContent='La référence de l’offre est obligatoire.';return;}if(!date){err.textContent='Renseignez la date de l’offre.';return;}
  var e=validerSel();if(e.length){err.textContent='Lignes à corriger (ou à décocher) : '+e.slice(0,6).join(' ; ')+(e.length>6?' …':'');return;}
  verifDoublon();if(S.dup){err.textContent='Cette référence existe déjà chez ce client : utilisez « Comparer et mettre à jour ».';return;}
  btn.disabled=true;btn.textContent='Enregistrement…';
  try{if(mode==='creer'){var c0=blankClient();c0[fields.name]=res.client;c0[fields.sources]='Créé depuis l’import de l’offre '+(res.numero||S.file.name);cid=String(c0[fields.id]);
      var cr=await dm.createClient(c0);if(!cr)throw new Error('création du client refusée');mgtFileSync('CREATE',cid,null,{events:[]});await rebuildClientCache();}
    var inc=res.lignes.filter(function(l){return l.sel;}),P=positionsDe(inc),doc={numero:res.numero,fichier:S.file.name,methode:res.methode,four:four};
    var lignes=inc.map(function(l){var x=ligneCrm(l,doc);x.pos=P.map?P.map[l.pos]:undefined;return LN.normalizeLine(x);}),t=LN.calcTotals(lignes),ts=new Date().toISOString();
    var o={offerId:ref,marque:$('ofMarque').value,devise:'EUR',machine:$('ofMachine').value.trim(),commercial:who(),type:($('ofType')&&$('ofType').value)||'Offre',status:'Actif',validation:'EN ATTENTE',progress:'En attente',sentDate:date,echeance:$('ofEch').value||'',
      amount:String(t.totalHT),montantSource:'LIGNES',lignes:lignes,totaux:{totalHT:t.totalHT,cout:t.cout,marge:t.marge,tauxMarge:t.tauxMarge,sansPrixAchat:t.sansPrixAchat,calculeLe:ts},note:$('ofNoteI').value.trim(),createdAt:ts,createdBy:who(),
      importDocument:{fichier:S.file.name,numero:res.numero||'',emetteur:res.emetteur||'',lecture:res.methode,offreFournisseur:four,client_lu:res.client||'',le:ts,par:who()},
      historique:[{ts:ts,user:who(),action:'IMPORT_PDF',detail:'offre créée depuis '+S.file.name+' ('+({texte:'texte du PDF',ocr:'OCR',word:'Word'}[res.methode]||res.methode)+') : '+lignes.length+' ligne(s) · total HT '+t.totalHT+(P.pos?' · '+P.pos.length+' POS':'')}]};
    if(P.pos)o.positions=P.pos;
    if(!four&&res.methode!=='word'){if(S.file.size>8*1024*1024)o.note=(o.note?o.note+' · ':'')+'PDF non joint (plus de 8 Mo)';else{o.pdfData=await fichierDataUrl(S.file);o.pdfName=S.file.name;}}
    var fresh=await dbGet('crm_clients',String(cid));if(!fresh)throw new Error('client introuvable');var list=offersOf(fresh).slice();if(list.some(function(x){return x&&String(x.offerId||'').trim()===ref;}))throw new Error('la référence '+ref+' existe déjà chez ce client');list.push(o);
    var ok=await dm.updateClient(String(cid),{Offres:list});if(!ok)throw new Error('enregistrement refusé');mgtFileSync('UPDATE',String(cid),null,{events:[]});
    await rebuildClientCache();S.dirty=false;fermer(true);refresh();montrerFamille(o.marque);say('Offre '+ref+' créée ('+lignes.length+' ligne(s), total HT '+n2(t.totalHT)+' EUR)'+(mode==='creer'?' — client « '+res.client+' » créé':'')+'.');}
  catch(x){err.textContent='Enregistrement impossible : '+(x&&x.message||x);btn.disabled=false;btn.textContent='Créer l’offre';}}

/* module Offres ouvert : affichage de la famille (Morgan / Macpi / Autres) où l'offre créée est rangée */
function montrerFamille(marque){try{var mo=$('offresModule');if(!mo||!mo.offsetParent||typeof offresUIState==='undefined')return;offresUIState.view=['MORGAN','MACPI'].indexOf(marque)>=0?marque:'AUTRE';offresUIState.q='';if(typeof renderOffresModule==='function')renderOffresModule();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(340,e)}}
/* ---------- 2) MISE À JOUR D'UNE OFFRE EXISTANTE (comparaison ligne par ligne) ---------- */
function comparer(o,res){var anc=(o.lignes||[]).map(function(l,i){return {i:i,l:l,k:String(l.reference||'').toUpperCase().trim()};}),used={},rows=[];
  res.lignes.forEach(function(n){if(!n.sel)return;var a=anc.find(function(x){return !used[x.i]&&x.k===n.article;});
    if(!a){rows.push({type:'nouvelle',n:n,coche:true});return;}used[a.i]=1;var d=[];
    if(numIn(a.l.quantite)!==n.q)d.push('quantite');if(n.pv!=null&&Math.abs((numIn(a.l.prixVente)||0)-n.pv)>0.005)d.push('prix');if(Math.abs((numIn(a.l.remise)||0)-(n.rem||0))>0.005)d.push('remise');
    rows.push({type:d.length?'modifiee':'identique',a:a,n:n,d:d,coche:d.length>0});});
  anc.forEach(function(a){if(!used[a.i])rows.push({type:'absente',a:a,coche:false});});return rows;}
function afficherComparaison(){var c=clients().find(function(x){return String(x[fields.id])===S.cible.cid;}),o=c&&offersOf(c)[S.cible.index];if(!o){ouvrir('Mise à jour impossible','<p class="ofErr">Offre introuvable.</p>','<button type="button" class="ofB" data-of="close">Fermer</button>');return;}
  S.offre=o;S.rows=comparer(o,S.res);var n={identique:0,modifiee:0,nouvelle:0,absente:0};S.rows.forEach(function(r){n[r.type]++;});
  var lab={identique:'<span class="ofTag ofGr">Identique</span>',modifiee:'<span class="ofTag ofAv">Modifiée</span>',nouvelle:'<span class="ofTag ofOk">Nouvelle ligne</span>',absente:'<span class="ofTag ofKo">Absente du PDF</span>'};
  var ref=(S.res.numero&&String(o.offerId||'')!==S.res.numero)?'<div class="ofBanner ofAvB" role="status">Attention : le document porte le n° <b>'+esc(S.res.numero)+'</b>, l’offre ouverte est <b>'+esc(o.offerId||'')+'</b>.</div>':'';
  var v=function(x,dec){return x==null?'—':esc(String(x).replace('.',','));};
  var b=bandeau(S.res)+ref+'<div class="ofBand"><div><b>Différences avec l’offre '+esc(o.offerId||'')+' :</b> <span class="ofTag ofGr">'+n.identique+' identique(s)</span> <span class="ofTag ofAv">'+n.modifiee+' modifiée(s)</span> <span class="ofTag ofOk">'+n.nouvelle+' nouvelle(s)</span> <span class="ofTag ofKo">'+n.absente+' absente(s) du PDF</span></div></div>'
   +'<div class="ofTw"><table class="ofT" id="ofCmp"><thead><tr><th>Appliquer</th><th>Réf.</th><th>Désignation</th><th class="n">Qté</th><th class="n">Prix</th><th class="n">Remise %</th><th>Différence</th></tr></thead><tbody>'
   +S.rows.map(function(r,i){var a=r.a&&r.a.l,nn=r.n,ch=r.type==='identique'?'—':'<input type="checkbox" data-ofc="'+i+'"'+(r.coche?' checked':'')+' aria-label="Appliquer : '+esc((nn||{}).article||a.reference)+'">';
     var cell=function(k,ka){if(r.type==='modifiee'&&r.d.indexOf(k)>=0)return '<span class="ofOld">'+v(a[ka])+'</span> <span class="ofNew">'+v(k==='quantite'?nn.q:k==='prix'?nn.pv:nn.rem)+'</span>';return v(nn?(k==='quantite'?nn.q:k==='prix'?nn.pv:nn.rem):a[ka]);};
     return '<tr data-ofrow="'+r.type+'"><td>'+ch+'</td><td class="b">'+esc(nn?nn.article:a.reference)+'</td><td class="ofD">'+esc(nn?nn.desig:a.designation)+'</td><td class="n">'+cell('quantite','quantite')+'</td><td class="n">'+cell('prix','prixVente')+'</td><td class="n">'+cell('remise','remise')+'</td><td>'+lab[r.type]+(r.type==='absente'?' <small>(cochez pour la retirer)</small>':'')+(nn&&nn.av.length?' <span class="ofTag ofAv">À vérifier : '+esc(nn.av.join(' ; '))+'</span>':'')+'</td></tr>';}).join('')+'</tbody></table></div>'
   +'<p class="ofNote">Par défaut : nouvelles lignes et modifications cochées ; une ligne absente du PDF n’est retirée que si vous la cochez. Les autres champs de l’offre (statut, validation, facture liée, relances, notes, PDF) ne sont pas modifiés. Les prix d’achat ne sont jamais modifiés.'+(S.res.offre_fournisseur?' Offre fournisseur : les prix restent ceux du Listing.':'')+'</p><p class="ofErr" id="ofErr" role="alert"></p>';
  ouvrir('Mettre à jour l’offre '+(o.offerId||'')+' — '+S.file.name,b,'<button type="button" class="ofB ofPri" data-of="appliquer">Appliquer les lignes cochées</button><button type="button" class="ofB" data-of="tout">Tout cocher</button><button type="button" class="ofB" data-of="close">Annuler</button>');}
async function appliquer(btn){var err=$('ofErr');err.textContent='';if(!can('offres','edit')){err.textContent='Modification d’offre non autorisée pour votre profil.';return;}
  var R=S.rows.filter(function(r){return r.coche&&r.type!=='identique';});if(!R.length){err.textContent='Aucune ligne cochée : rien à appliquer.';return;}
  var bad=LN.validateLines(R.filter(function(r){return r.n;}).map(function(r){return {reference:r.n.article,designation:r.n.desig||r.n.article,quantite:r.n.q,prixVente:r.n.pv,remise:r.n.rem};}));if(bad.length){err.textContent='Lignes à corriger : '+bad.slice(0,6).join(' ; ');return;}
  btn.disabled=true;btn.textContent='Enregistrement…';
  try{var cid=S.cible.cid,fresh=await dbGet('crm_clients',String(cid));if(!fresh)throw new Error('client introuvable');var list=offersOf(fresh).slice(),k=S.cible.offerId?list.findIndex(function(x){return x&&String(x.offerId)===String(S.cible.offerId);}):S.cible.index;if(k<0||!list[k])throw new Error('offre introuvable');
    var o=Object.assign({},list[k]),old=(o.lignes||[]).slice(),doc={numero:S.res.numero,fichier:S.file.name,methode:S.res.methode,four:S.res.offre_fournisseur},cnt={m:0,a:0,r:0},rm={},ts=new Date().toISOString();
    R.forEach(function(r){if(r.type==='modifiee'){var x=Object.assign({},old[r.a.i]);x.quantite=r.n.q;if(r.n.pv!=null)x.prixVente=r.n.pv;x.remise=r.n.rem||0;x.origine=Object.assign({},x.origine||{},{maj_import:{document:doc.numero||'',fichier:doc.fichier,le:ts,avant:{quantite:old[r.a.i].quantite,prixVente:old[r.a.i].prixVente,remise:old[r.a.i].remise}}});old[r.a.i]=LN.normalizeLine(x);cnt.m++;}
      else if(r.type==='absente'){rm[r.a.i]=1;cnt.r++;}});
    var nouv=R.filter(function(r){return r.type==='nouvelle';}).map(function(r){var x=ligneCrm(r.n,doc);var tit=(S.res.rubriques.find(function(g){return g.n===r.n.pos;})||{}).titre,ex=(o.positions||[]).find(function(p){return tit&&p.titre===tit;});x.pos=ex?ex.n:(o.positions&&o.positions.length?o.positions.length:undefined);cnt.a++;return LN.normalizeLine(x);});
    var lignes=old.filter(function(l,i){return !rm[i];}).concat(nouv),t=LN.calcTotals(lignes),had=(o.lignes||[]).length;
    o.lignes=lignes;o.montantSource=lignes.length?'LIGNES':'SAISI';if(lignes.length){o.amount=String(t.totalHT);o.devise='EUR';o.totaux={totalHT:t.totalHT,cout:t.cout,marge:t.marge,tauxMarge:t.tauxMarge,sansPrixAchat:t.sansPrixAchat,calculeLe:ts};}else delete o.totaux;
    o.historique=(Array.isArray(o.historique)?o.historique:[]).concat([{ts:ts,user:who(),action:'MAJ_IMPORT_PDF',detail:'depuis '+S.file.name+(doc.numero?' (n° '+doc.numero+')':'')+' : '+cnt.m+' modifiée(s), '+cnt.a+' ajoutée(s), '+cnt.r+' retirée(s) · lignes '+had+' → '+lignes.length+' · total HT '+t.totalHT}]);
    list[k]=o;var ok=await dm.updateClient(String(cid),{Offres:list});if(!ok)throw new Error('enregistrement refusé');mgtFileSync('UPDATE',String(cid),null,{events:[]});
    await rebuildClientCache();S.dirty=false;var ci=S.cible;fermer(true);refresh();say('Offre '+(o.offerId||'')+' mise à jour : '+cnt.m+' modifiée(s), '+cnt.a+' ajoutée(s), '+cnt.r+' retirée(s).');
    try{if(typeof window.openOffreEdit==='function'){var c2=clients().find(function(x){return String(x[fields.id])===String(ci.cid);}),i2=offersOf(c2).findIndex(function(x){return x&&String(x.offerId)===String(o.offerId);});if(i2>=0)window.openOffreEdit(ci.cid,i2);}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(341,e)}}
  catch(x){err.textContent='Enregistrement impossible : '+(x&&x.message||x);btn.disabled=false;btn.textContent='Appliquer les lignes cochées';}}

/* ---------- événements de la fenêtre ---------- */
M.addEventListener('click',function(e){var b=e.target.closest('[data-of]');if(!b)return;var a=b.getAttribute('data-of');
  if(a==='close')fermer();else if(a==='creer')creer(b);else if(a==='appliquer')appliquer(b);
  else if(a==='tout'){S.rows.forEach(function(r){if(r.type!=='identique')r.coche=true;});[].forEach.call(M.querySelectorAll('[data-ofc]'),function(x){x.checked=true;});}
  else if(a==='versmaj'&&S.dup){var d=S.dup,c=clients().find(function(x){return String(x[fields.id])===d.cid;});S.mode='maj';S.cible={cid:d.cid,index:d.index,offerId:(offersOf(c)[d.index]||{}).offerId};afficherComparaison();}});
M.addEventListener('change',function(e){var t=e.target;
  if(t.matches('[data-ofs]')){var l=S.res.lignes[+t.getAttribute('data-ofs')];l.sel=t.checked;t.closest('tr').classList.toggle('ofOff',!t.checked);var tv=$('ofTotV');if(tv)tv.textContent=n2(totalSel());S.dirty=true;}
  else if(t.matches('[data-ofc]')){S.rows[+t.getAttribute('data-ofc')].coche=t.checked;}
  else if(t.matches('[data-oflst]')){var li=S.res.lignes[+t.getAttribute('data-oflst')],ch=t.value===''?null:li.lstChoix[+t.value];li.lst=ch;li.av=li.av.filter(function(x){return !/plusieurs articles/.test(x);});if(!ch)li.av.push('plusieurs articles du Listing portent cette référence : choisissez-le');
    if(S.res.offre_fournisseur){li.pv=ch&&ch.prixVente!=null?+ch.prixVente:null;var ip=M.querySelector('[data-off="pv"][data-ofi="'+li._i+'"]');if(ip)ip.value=li.pv==null?'':String(li.pv).replace('.',',');}S.dirty=true;}
  else if(t.name==='ofCliMode'){S.choixCli=t.value;var L=$('ofCliSelL');if(L)L.hidden=t.value!=='existant';verifDoublon();}
  else if(t.id==='ofCliSel'){S.cid=t.value;verifDoublon();}});
M.addEventListener('input',function(e){var t=e.target;if(t.id==='ofRef'){verifDoublon();return;}if(!t.matches('[data-off]'))return;var l=S.res.lignes[+t.getAttribute('data-ofi')],k=t.getAttribute('data-off'),v=numIn(t.value);
  if(k==='q')l.q=v;else if(k==='pv')l.pv=v;else l.rem=v||0;var m=l.q!=null&&l.pv!=null?l.q*l.pv*(1-(l.rem||0)/100):null,c=M.querySelector('[data-ofm="'+l._i+'"]');if(c)c.textContent=n2(m);var tv=$('ofTotV');if(tv)tv.textContent=n2(totalSel());S.dirty=true;});
M.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();fermer();}});

/* ---------- boutons d'entrée ---------- */
function boutonModule(){var add=$('offresAddBtn');if(!add||$('offresImportPdfBtn'))return;var b=document.createElement('button');b.type='button';b.id='offresImportPdfBtn';b.className='secondary';b.textContent='Importer une offre (PDF / Word)';b.title='Créer une offre depuis un PDF, un scan ou un document Word';
  add.parentNode.insertBefore(b,add.nextSibling);b.addEventListener('click',function(){if(!can('offres','create')){say('Création d’offre non autorisée pour votre profil.');return;}choisirFichier(function(f){demarrer(f,null);});});b.hidden=!can('offres','create');}
var CUR=null;
if(window.MGT_OFFRES){MGT_OFFRES.apresEdition.push(function(cid,index){try{var c=clients().find(function(x){return String(x[fields.id])===String(cid);}),o=offersOf(c)[index];CUR=o?{cid:String(cid),index:index,offerId:o.offerId||''}:null;boutonEdit();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(342,e)}});} /* V4.7.1_A10 : traitement n° 3, inscrit au lieu d'une enveloppe */
function boutonEdit(){var m=$('offreEditModal');if(!m)return;var b=$('offreMajPdfBtn');if(!b){var head=m.querySelector('.eventHead'),close=$('offreEditCloseBtn');b=document.createElement('button');b.type='button';b.id='offreMajPdfBtn';b.className='secondary';b.textContent='Mettre à jour depuis un PDF';b.title='Comparer l’offre avec un PDF ou un document Word, ligne par ligne';
    if(close&&close.parentNode)close.parentNode.insertBefore(b,close);else if(head)head.appendChild(b);
    b.addEventListener('click',function(){if(!CUR)return;if(!can('offres','edit')){say('Modification d’offre non autorisée pour votre profil.');return;}var cible=Object.assign({},CUR);choisirFichier(function(f){var em=$('offreEditModal');if(em)em.hidden=true;demarrer(f,cible);});});}
  b.hidden=!can('offres','edit');}
boutonModule();document.addEventListener('mgt-crm-user-ready',function(){setTimeout(function(){var b=$('offresImportPdfBtn');if(b)b.hidden=!can('offres','create');var e=$('offreMajPdfBtn');if(e)e.hidden=!can('offres','edit');},0);});
window.MGT_OFFRES_IMPORT={version:VERSION,importer:function(f){return demarrer(f,null);},mettreAJour:function(f,cid,index){var c=clients().find(function(x){return String(x[fields.id])===String(cid);}),o=offersOf(c)[index];return demarrer(f,{cid:String(cid),index:index,offerId:o&&o.offerId||''});},etat:function(){return S;}};
})();
