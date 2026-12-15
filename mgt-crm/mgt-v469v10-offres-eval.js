/* =====================================================================
   MGT CRM V4.6.9V10 — OFFRES : ÉVALUATION DU PROJET + IMPORTANCE CLIENT + APERÇU (sans marges)
   1) « Modifier l'offre » et « Ajouter une offre » : section « Évaluation du projet »
      - probabilite de reussite : saisie libre (0 a 100 %) ou paliers 10 / 25 / 50 / 75 / 90 % ;
      - annee d'investissement prevue, semestre (S1 / S2 / non precise), trimestre facultatif
        (T1-T2 = S1, T3-T4 = S2) ;
      - resultat automatique : Gagnee (validation VALIDE ou resultat « gagne »), Perdue (REFUSE ou
        « perdu »), En cours sinon.
      Champs de l'offre : probability (existant), investAnnee, investSemestre, investTrimestre.
   2) Cartes d'offre : etiquettes Etat / % / Investissement.
   3) Fiche client : « Importance pour les offres » (nouveau champ ImportanceOffres, valide par
      l'utilisateur) : Automatique (Score importance + montant total des offres) ou Manuel (A/B/C).
   4) Onglets Offres Morgan / Macpi / Autres : « Aperçu » + PDF / Word / Excel de la liste des offres,
      SANS prix d'achat, coût ni marge ; classement : importance du client puis % de reussite.
   V4.6.9V13 : correction — repartition par onglet identique a celle des cartes (pieces -> « Autres offres »).
   V4.6.9V13 : aperçu et exports de la liste en DEUX versions au choix : « Sans marges » (par defaut) ou
     « Avec marges » (document interne : marge et taux par offre, marge totale ; droit d'export requis).
   Ecritures : meme mecanisme que les autres modules (dm.updateClient + file de synchronisation).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9V13';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function F(k){try{return fields[k];}catch(e){return k;}}
function nrm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').trim();}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function clients(){try{return Array.isArray(CLIENTS)?CLIENTS:[];}catch(e){return [];}}
function clientById(id){return clients().find(function(c){return String(c[F('id')])===String(id);})||null;}
function num(v){if(v===''||v==null)return null;var n=typeof v==='number'?v:Number(String(v).replace(/[\s  €%]/g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function n2(n){return n==null?'':Number(n).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/[  ]/g,' ');}
function iso(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function can(mod,a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN(mod,a);}catch(e){return true;}}
function toast2(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(294,e)}}

/* ---------- regles ---------- */
var STEPS=[10,25,50,75,90];
function prob(o){var p=num(o&&o.probability);if(p==null)return null;if(p>0&&p<=1&&/[.,]/.test(String(o.probability)))p=p*100;return Math.max(0,Math.min(100,Math.round(p)));}
function result(o){var v=nrm(o&&o.validation),r=nrm(o&&o.result);
  if(v==='valide')return 'win';if(v==='refuse')return 'lost';if(/^gagn/.test(r))return 'win';if(/^perdu/.test(r))return 'lost';return 'run';}
var RES={win:'Gagnée',lost:'Perdue',run:'En cours'};
function semOf(o){var t=String(o&&o.investTrimestre||'');if(/^T[12]$/.test(t))return 'S1';if(/^T[34]$/.test(t))return 'S2';var s=String(o&&o.investSemestre||'');return /^S[12]$/.test(s)?s:'';}
function investLabel(o){var y=String(o&&o.investAnnee||'').trim(),s=semOf(o),t=String(o&&o.investTrimestre||'');return y?[y,s,/^T[1-4]$/.test(t)?t:''].filter(Boolean).join(' · '):'';}
/* V4.6.9V13 : meme regle que les onglets du CRM (window.offerMarqueGroup : les offres de pieces vont dans « Autres offres ») */
function family(o){try{if(typeof window.offerMarqueGroup==='function'){var g=window.offerMarqueGroup(o);if(g==='MORGAN'||g==='MACPI'||g==='AUTRE')return g;}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(295,e)}var m=nrm(o&&o.marque);return m==='morgan'?'MORGAN':m==='macpi'?'MACPI':'AUTRE';}
var FAM={MORGAN:'Offres Morgan',MACPI:'Offres Macpi',AUTRE:'Autres offres'};
function total(o){var t=o&&o.totaux&&num(o.totaux.totalHT);if((o&&o.lignes||[]).length){if(t==null)try{t=num(window.MGT_LINES.calcTotals(o.lignes).totalHT);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(296,e)}if(t!=null)return {v:t,dev:'EUR'};}var a=num(o&&o.amount);return {v:a,dev:String(o&&o.devise||'EUR')||'EUR'};}
function entries(){var r=[];try{r=offerEntries();}catch(e){clients().forEach(function(c){(Array.isArray(c.Offres)?c.Offres:[]).forEach(function(o,i){if(o)r.push({client:c,offer:o,index:i});});});}return r;}

/* ---------- importance du client ---------- */
function offersTotalEUR(c){return (Array.isArray(c&&c.Offres)?c.Offres:[]).reduce(function(s,o){var t=o&&total(o);return s+(t&&t.dev==='EUR'&&t.v>0?t.v:0);},0);}
var impCache=null,impKey='';
function autoTable(){var cl=clients(),k=cl.length+'|'+cl.map(function(c){return (c[F('id')]||'')+':'+(c[F('score')]||'')+':'+(Array.isArray(c.Offres)?c.Offres.length:0)+':'+offersTotalEUR(c);}).join(',');
  if(impCache&&k===impKey)return impCache;impKey=k;
  var tot=cl.map(function(c){return {id:String(c[F('id')]),t:offersTotalEUR(c)};}),pos=tot.filter(function(x){return x.t>0;}).sort(function(a,b){return a.t-b.t;}),n=pos.length,rank={};
  pos.forEach(function(x,i){rank[x.id]=n>1?i/(n-1):1;});
  impCache={};cl.forEach(function(c){var id=String(c[F('id')]),sc=num(c[F('score')]),s=sc==null?0:Math.max(0,Math.min(100,sc))/100,p=rank[id]||0,pts=Math.round(50*s+50*p),t=offersTotalEUR(c);
    impCache[id]={pts:pts,level:pts>=60?'A':pts>=35?'B':'C',score:sc,total:t};});return impCache;}
function importance(c){var id=String(c&&c[F('id')]),a=autoTable()[id]||{pts:0,level:'C',score:null,total:0},m=c&&c.ImportanceOffres;
  var why='score '+(a.score==null?'—':a.score)+' + '+(a.total>=1000?Math.round(a.total/1000)+' k€':n2(a.total)+' €')+' d’offres';
  if(m&&m.mode==='manuel'&&/^[ABC]$/.test(m.niveau))return {level:m.niveau,manual:true,pts:a.pts,auto:a.level,why:'manuel'+(m.motif?' ('+m.motif+')':''),autoWhy:why};
  return {level:a.level,manual:false,pts:a.pts,auto:a.level,why:'auto · '+why,autoWhy:why};}
var LV={A:3,B:2,C:1};

/* =================== 1) SECTION « ÉVALUATION DU PROJET » =================== */
function yearOpts(cur){var y=new Date().getFullYear(),L=[];for(var i=y-1;i<=y+6;i++)L.push(String(i));if(cur&&L.indexOf(cur)<0)L.unshift(cur);
  return '<option value="">Non renseignée</option>'+L.map(function(v){return '<option value="'+v+'"'+(v===cur?' selected':'')+'>'+v+'</option>';}).join('');}
function sectionHtml(pfx,o,probInput){var y=String(o.investAnnee||''),s=semOf(o)||String(o.investSemestre||''),t=String(o.investTrimestre||''),p=prob(o);
  var seg=function(name,vals,cur){return vals.map(function(v){var val=v[0],on=val===cur;return '<button type="button" class="oevSegB'+(on?' on':'')+'" data-oev-seg="'+name+'" data-v="'+val+'" aria-pressed="'+on+'">'+v[1]+'</button>';}).join('');};
  return '<div class="oevSec" id="'+pfx+'Sec" data-oev-pfx="'+pfx+'"><div class="oevHead"><h4>Évaluation du projet</h4><span class="oevRes" id="'+pfx+'Res"></span></div>'
   +'<div class="oevGrid"><div class="oevF oevProb"><label for="'+pfx+'Prob">Probabilité de réussite (%)</label><div class="oevPin">'+probInput+'<span aria-hidden="true">%</span></div>'
   +'<div class="oevChips" role="group" aria-label="Paliers de probabilité">'+STEPS.map(function(v){return '<button type="button" class="oevChip'+(p===v?' on':'')+'" data-oev-step="'+v+'" aria-pressed="'+(p===v)+'">'+v+' %</button>';}).join('')+'</div><div class="oevHint">Saisie libre (0 à 100) ou clic sur un palier</div><div class="oevErr" id="'+pfx+'ProbErr" role="alert"></div></div>'
   +'<div class="oevF"><label for="'+pfx+'Year">Année d’investissement prévue</label><select id="'+pfx+'Year" data-offer-field="investAnnee">'+yearOpts(y)+'</select></div>'
   +'<div class="oevF"><span class="oevL" id="'+pfx+'SemL">Semestre</span><div class="oevSeg" role="group" aria-labelledby="'+pfx+'SemL">'+seg('sem',[['S1','S1'],['S2','S2'],['','Non précisé']],s)+'</div><input type="hidden" data-offer-field="investSemestre" id="'+pfx+'Sem" value="'+esc(s)+'"></div>'
   +'<div class="oevF"><span class="oevL" id="'+pfx+'TriL">Trimestre (facultatif)</span><div class="oevSeg" role="group" aria-labelledby="'+pfx+'TriL">'+seg('tri',[['T1','T1'],['T2','T2'],['T3','T3'],['T4','T4'],['','—']],t)+'</div><input type="hidden" data-offer-field="investTrimestre" id="'+pfx+'Tri" value="'+esc(t)+'"><div class="oevHint">T1-T2 = S1 · T3-T4 = S2</div></div></div>'
   +'<div class="oevRule">Résultat automatique : <span class="oevB win">✔ Gagnée</span> si validation VALIDE · <span class="oevB lost">✖ Perdue</span> si REFUSE · <span class="oevB run">● En cours</span> sinon</div></div>';}
function syncSeg(sec){var s=sec.querySelector('[data-offer-field="investSemestre"]').value,t=sec.querySelector('[data-offer-field="investTrimestre"]').value;
  sec.querySelectorAll('[data-oev-seg]').forEach(function(b){var n=b.getAttribute('data-oev-seg'),v=b.getAttribute('data-v'),on=(n==='sem'?s:t)===v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
    if(n==='tri'&&v){var bad=(s==='S1'&&/T[34]/.test(v))||(s==='S2'&&/T[12]/.test(v));b.disabled=bad;b.classList.toggle('off',bad);}});}
function syncChips(sec){var inp=sec.querySelector('[data-oev-prob]'),p=num(inp&&inp.value);sec.querySelectorAll('[data-oev-step]').forEach(function(b){var on=p===Number(b.getAttribute('data-oev-step'));b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
  var err=sec.querySelector('.oevErr'),raw=String(inp&&inp.value||'').trim();if(err)err.textContent=raw&&(p==null||p<0||p>100)?'Probabilité invalide : saisissez un nombre entre 0 et 100.':'';}
function resultOf(scope){var v=scope.querySelector('[data-offer-field="validation"],#newOfferValidation'),r=scope.querySelector('[data-offer-field="result"]');return result({validation:v&&v.value,result:r&&r.value});}
function syncRes(sec,scope){var e=sec.querySelector('.oevRes');if(!e)return;var k=resultOf(scope||document);e.className='oevRes oevB '+k;e.textContent=(k==='win'?'✔ ':k==='lost'?'✖ ':'● ')+RES[k];}
function decorateEdit(){var body=$('offreEditBody');if(!body||$('oevESec'))return;var row=body.querySelector('[data-offer-field="probability"]');if(!row)return;
  var o={};try{var st=offreEditState,c=st&&clientById(st.clientId);o=(c&&c.Offres&&c.Offres[st.index])||{};}catch(e){globalThis.__mgtC&&globalThis.__mgtC(297,e)}
  var holder=document.createElement('div');holder.innerHTML=sectionHtml('oevE',o,'<span id="oevEProbSlot"></span>');var sec=holder.firstChild;
  var first=body.firstElementChild;(first&&first.nextSibling)?body.insertBefore(sec,first.nextSibling):body.appendChild(sec);
  /* le champ « Prob. % » existant est deplace dans la section (meme champ, meme enregistrement) */
  row.id='oevEProb';row.setAttribute('data-oev-prob','1');row.setAttribute('inputmode','decimal');row.setAttribute('aria-describedby','oevEProbErr');row.placeholder='ex. 75';var p=prob(o);if(p!=null&&String(row.value).trim()!==String(p))row.value=String(p);
  $('oevEProbSlot').replaceWith(row);syncSeg(sec);syncChips(sec);syncRes(sec,body);}
function decorateNew(){var m=$('offreNewModal');if(!m||$('oevNSec'))return;var ref=$('newOfferNote')||$('newOfferValidation');if(!ref)return;
  var holder=document.createElement('div');holder.innerHTML=sectionHtml('oevN',{},'<input id="oevNProb" data-oev-prob="1" data-oev-new="probability" inputmode="decimal" placeholder="ex. 75" aria-describedby="oevNProbErr">');var sec=holder.firstChild;
  sec.querySelectorAll('[data-offer-field]').forEach(function(x){x.setAttribute('data-oev-new',x.getAttribute('data-offer-field'));x.removeAttribute('data-offer-field');});
  var box=ref.closest('.field,label,div');(box&&box.parentNode?box.parentNode:m.querySelector('.eventBox')).insertBefore(sec,box?box.nextSibling:null);
  syncSegN(sec);syncChips(sec);syncRes(sec,m);wrapNewSave();}
function syncSegN(sec){var s=sec.querySelector('[data-oev-new="investSemestre"]'),t=sec.querySelector('[data-oev-new="investTrimestre"]');
  sec.querySelectorAll('[data-oev-seg]').forEach(function(b){var n=b.getAttribute('data-oev-seg'),v=b.getAttribute('data-v'),on=(n==='sem'?s.value:t.value)===v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
    if(n==='tri'&&v){var bad=(s.value==='S1'&&/T[34]/.test(v))||(s.value==='S2'&&/T[12]/.test(v));b.disabled=bad;b.classList.toggle('off',bad);}});}
function newValues(){var sec=$('oevNSec');if(!sec)return null;var g=function(k){var e=sec.querySelector('[data-oev-new="'+k+'"]');return e?String(e.value||'').trim():'';};
  var p=num(g('probability'));return {probability:g('probability')===''?'':(p==null?g('probability'):String(Math.max(0,Math.min(100,Math.round(p))))),investAnnee:g('investAnnee'),investSemestre:g('investSemestre'),investTrimestre:g('investTrimestre')};}
function resetNew(){var sec=$('oevNSec');if(!sec)return;sec.querySelectorAll('[data-oev-new]').forEach(function(e){e.value='';});syncSegN(sec);syncChips(sec);}
/* « Ajouter une offre » : la sauvegarde existante cree l'offre ; ensuite (avant l'ecriture des lignes d'articles) on complete l'offre creee */
function wrapNewSave(){var b=$('offreNewSaveBtn');if(!b||typeof b.onclick!=='function'||b.onclick.__oev)return;var base=b.onclick;
  var w=async function(ev){var vals=newValues(),cid=($('newOfferClient')||{}).value,ref=String(($('newOfferRef')||{}).value||'').trim(),m=$('offreNewModal');
    var err=$('oevNProbErr');if(err&&err.textContent){MGT_DLG.informer(err.textContent);return;}
    var r=await base.call(this,ev);
    try{if(m&&m.hidden&&vals&&cid&&ref&&(vals.probability||vals.investAnnee||vals.investSemestre||vals.investTrimestre)){await writeFields(cid,function(o){return String(o.offerId||'').trim()===ref;},vals,'CREATION');resetNew();}}catch(e){console.warn('[EVAL OFFRES] nouvelle offre',e);MGT_DLG.informer('Offre créée, mais l’évaluation du projet n’a pas pu être enregistrée : '+e.message);}
    return r;};w.__oev=1;b.onclick=w;}
async function writeFields(cid,findFn,vals,action){var fresh=await dbGet('crm_clients',String(cid));if(!fresh)throw new Error('client introuvable');
  var list=(Array.isArray(fresh.Offres)?fresh.Offres:[]).slice(),k=-1;for(var i=list.length-1;i>=0;i--){if(list[i]&&findFn(list[i],i)){k=i;break;}}if(k<0)throw new Error('offre introuvable');
  var o=Object.assign({},list[k]);Object.keys(vals).forEach(function(x){o[x]=vals[x];});
  o.historique=(Array.isArray(o.historique)?o.historique:[]).concat([{ts:new Date().toISOString(),user:who(),action:'EVALUATION',detail:'probabilité '+(vals.probability||'—')+' % · investissement '+(investLabel(vals)||'non renseigné')+(action?' ('+action.toLowerCase()+')':'')}]);
  list[k]=o;var res=await dm.updateClient(String(cid),{Offres:list});if(!res)throw new Error('enregistrement refusé');try{mgtFileSync('UPDATE',String(cid),null,{events:[]});}catch(e){}
  try{var c=clientById(cid);if(c)c.Offres=list;}catch(e){}return o;}
/* interactions (fenetres Modifier / Ajouter) */
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.oevSec [data-oev-step],.oevSec [data-oev-seg]');if(!b)return;e.preventDefault();var sec=b.closest('.oevSec'),isNew=sec.id==='oevNSec';
  if(b.hasAttribute('data-oev-step')){var inp=sec.querySelector('[data-oev-prob]');inp.value=b.getAttribute('data-oev-step');inp.dispatchEvent(new Event('input',{bubbles:true}));syncChips(sec);return;}
  var n=b.getAttribute('data-oev-seg'),v=b.getAttribute('data-v'),sel=function(k){return sec.querySelector(isNew?'[data-oev-new="'+k+'"]':'[data-offer-field="'+k+'"]');};
  if(n==='sem'){sel('investSemestre').value=v;var t=sel('investTrimestre');if((v==='S1'&&/T[34]/.test(t.value))||(v==='S2'&&/T[12]/.test(t.value)))t.value='';}
  else{sel('investTrimestre').value=v;if(/^T[12]$/.test(v))sel('investSemestre').value='S1';if(/^T[34]$/.test(v))sel('investSemestre').value='S2';}
  if(isNew)syncSegN(sec);else syncSeg(sec);},true);
document.addEventListener('input',function(e){var sec=e.target.closest&&e.target.closest('.oevSec');if(sec&&e.target.hasAttribute('data-oev-prob')){var v=e.target.value,c=v.replace(/[^\d.,]/g,'');if(c!==v)e.target.value=c;syncChips(sec);}},true);
document.addEventListener('change',function(e){var t=e.target;if(!t||!t.matches)return;if(t.matches('#offreEditBody [data-offer-field="validation"],#offreEditBody [data-offer-field="result"]')){var s=$('oevESec');if(s)syncRes(s,$('offreEditBody'));}
  if(t.id==='newOfferValidation'){var n=$('oevNSec');if(n)syncRes(n,$('offreNewModal'));}},true);
/* enregistrement « Modifier l'offre » : refuse une probabilite invalide ; la valeur est normalisee (ex. « 75 % » -> 75) */
/* au niveau de la fenetre (capture) : avant l'interception des lignes d'articles, qui lance la sauvegarde existante */
window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#offreEditSaveBtn');if(!b)return;var sec=$('oevESec');if(!sec)return;var inp=$('oevEProb'),raw=String(inp&&inp.value||'').trim();if(!raw)return;var p=num(raw);
  if(p==null||p<0||p>100){e.preventDefault();e.stopImmediatePropagation();syncChips(sec);MGT_DLG.informer('Probabilité invalide : saisissez un nombre entre 0 et 100.');inp.focus();return;}inp.value=String(Math.round(p));},true);
['pointerdown','keydown','focusin'].forEach(function(t){document.addEventListener(t,function(e){if(e.target&&e.target.closest&&e.target.closest('#offreNewSaveBtn'))wrapNewSave();},true);});

/* =================== 2) CARTES D'OFFRE =================== */
function decorateCards(){document.querySelectorAll('article.offresCard').forEach(function(card){var ed=card.querySelector('[data-offre-edit]');if(!ed)return;var key=ed.getAttribute('data-offre-edit'),p=key.split('|'),c=clientById(p[0]),o=c&&c.Offres&&c.Offres[Number(p[1])];if(!o)return;
    var k=result(o),pr=prob(o),inv=investLabel(o),sig=key+'|'+k+'|'+pr+'|'+inv,box=card.querySelector('.oevTags');if(box&&box.getAttribute('data-sig')===sig)return;
    var h='<span class="oevB '+k+'">'+(k==='win'?'✔ ':k==='lost'?'✖ ':'● ')+RES[k]+'</span>'+(pr!=null?'<span class="oevB pr" title="Probabilité de réussite">'+pr+' %</span>':'')+(inv?'<span class="oevB inv" title="Investissement prévu">Invest. '+esc(inv)+'</span>':'');
    if(!box){box=document.createElement('div');box.className='oevTags';var hd=card.querySelector(':scope > .offresCardHead');if(hd)hd.parentNode.insertBefore(box,hd.nextSibling);else{var act=ed.parentNode;act.parentNode.insertBefore(box,act);}}box.setAttribute('data-sig',sig);box.innerHTML=h;});}

/* =================== 3) FICHE CLIENT : IMPORTANCE =================== */
function impHtml(c){var im=importance(c),m=c.ImportanceOffres||{},man=m.mode==='manuel',ed=can('clients','edit');
  return '<label>Importance pour les offres</label><div class="oevImp"><div class="oevImpTop"><span class="oevB imp">Importance '+im.level+'</span><span class="oevImpWhy">'+esc(im.manual?'Manuel'+(m.motif?' — '+m.motif:'')+' · automatique : '+im.auto+' ('+im.autoWhy+')':'Automatique : '+im.autoWhy)+'</span></div>'
   +'<div class="oevImpForm"><label class="oevF"><span>Mode</span><select data-oev-imp="mode"'+(ed?'':' disabled')+'><option value="auto"'+(man?'':' selected')+'>Automatique</option><option value="manuel"'+(man?' selected':'')+'>Manuel</option></select></label>'
   +'<label class="oevF"><span>Niveau (manuel)</span><select data-oev-imp="niveau"'+(ed&&man?'':' disabled')+'>'+['A','B','C'].map(function(v){return '<option value="'+v+'"'+((m.niveau||im.auto)===v?' selected':'')+'>'+v+'</option>';}).join('')+'</select></label>'
   +'<label class="oevF oevImpMotif"><span>Motif (facultatif)</span><input data-oev-imp="motif" value="'+esc(m.motif||'')+'" placeholder="ex. client important mais peu fidèle"'+(ed&&man?'':' disabled')+'></label>'
   +'<button type="button" class="secondary oevImpSave" data-oev-imp-save="'+esc(c[F('id')])+'"'+(ed?'':' disabled')+'>Enregistrer</button></div><div class="oevImpMsg" role="status" aria-live="polite"></div></div>';}
function decorateClient(){var det=$('detail');if(!det)return;var s=null;try{s=state&&state.selected;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(300,e)}if(!s)return;var c=clientById(s[F('id')])||s,cid=String(c[F('id')]);
  var cur=det.querySelector('.oevImpField'),sig=cid+'|'+JSON.stringify(c.ImportanceOffres||{})+'|'+importance(c).level;if(cur&&cur.getAttribute('data-sig')===sig)return;
  if(cur&&cur.contains(document.activeElement))return;
  var host=[].slice.call(det.querySelectorAll('.field')).find(function(f){var l=f.querySelector(':scope > label');return l&&/^Offres$/.test(l.textContent.trim());});if(!host&&!cur)return;
  var f=cur||document.createElement('div');f.className='field oevImpField';f.setAttribute('data-sig',sig);f.innerHTML=impHtml(c);if(!cur)host.parentNode.insertBefore(f,host);}
document.addEventListener('change',function(e){var t=e.target;if(!t.closest||!t.closest('.oevImpField'))return;if(t.getAttribute('data-oev-imp')==='mode'){var f=t.closest('.oevImpField'),man=t.value==='manuel';f.querySelectorAll('[data-oev-imp="niveau"],[data-oev-imp="motif"]').forEach(function(x){x.disabled=!man;});}},true);
document.addEventListener('click',async function(e){var b=e.target.closest&&e.target.closest('[data-oev-imp-save]');if(!b)return;e.preventDefault();e.stopPropagation();var f=b.closest('.oevImpField'),cid=b.getAttribute('data-oev-imp-save'),msg=f.querySelector('.oevImpMsg');
  var g=function(k){var x=f.querySelector('[data-oev-imp="'+k+'"]');return x?String(x.value||'').trim():'';},mode=g('mode'),val={mode:mode==='manuel'?'manuel':'auto',niveau:mode==='manuel'?g('niveau'):'',motif:mode==='manuel'?g('motif'):'',majLe:new Date().toISOString(),majPar:who()};
  b.disabled=true;try{var fresh=await dbGet('crm_clients',String(cid));if(!fresh)throw new Error('client introuvable');var prev=fresh.ImportanceOffres||null;
    var res=await dm.updateClient(String(cid),{ImportanceOffres:val});if(!res)throw new Error('enregistrement refusé');try{mgtFileSync('UPDATE',String(cid),null,{events:[]});}catch(x){}
    await rebuildClientCache();impCache=null;try{if(state&&state.selected&&String(state.selected[F('id')])===String(cid))state.selected=clientById(cid)||state.selected;}catch(x){}
    var c=clientById(cid);f.removeAttribute('data-sig');f.innerHTML=impHtml(c||fresh);var m2=f.querySelector('.oevImpMsg');if(m2)m2.textContent='Importance enregistrée : '+importance(c||fresh).level+(val.mode==='manuel'?' (manuel)':' (automatique)')+'.';decorateCards();}
  catch(err){if(msg)msg.textContent='Impossible : '+err.message;b.disabled=false;}},true);

/* =================== 4) APERÇU DES OFFRES (sans marges) =================== */
var FL={etat:'',annee:'',per:'',cli:'',com:'',mode:'ext'};
function canExp(){return can('offres','export')&&window.MGT_A3_PA===true;}
function withMarge(){return FL.mode==='int'&&canExp();}
function marge(o){var L=o&&Array.isArray(o.lignes)?o.lignes:[];if(!L.length)return null;try{var t=window.MGT_LINES.calcTotals(L);return {m:num(t.marge),ht:num(t.totalHT),sansPA:t.sansPrixAchat||0};}catch(e){return null;}}
function famRows(fam){return entries().filter(function(x){return family(x.offer)===fam;});}
function sortRows(L){return L.slice().sort(function(a,b){var ia=importance(a.client),ib=importance(b.client);if(LV[ia.level]!==LV[ib.level])return LV[ib.level]-LV[ia.level];if(ia.pts!==ib.pts)return ib.pts-ia.pts;
  var na=String(a.client[F('name')]||''),nb=String(b.client[F('name')]||'');if(na!==nb)return na.localeCompare(nb,'fr');var pa=prob(a.offer),pb=prob(b.offer);if(result(a.offer)==='win')pa=101;if(result(b.offer)==='win')pb=101;return (pb==null?-1:pb)-(pa==null?-1:pa);});}
function matchF(x){var o=x.offer;if(FL.etat&&result(o)!==FL.etat)return false;if(FL.annee){if(FL.annee==='-'){if(String(o.investAnnee||''))return false;}else if(String(o.investAnnee||'')!==FL.annee)return false;}
  if(FL.per){if(/^S/.test(FL.per)){if(semOf(o)!==FL.per)return false;}else if(String(o.investTrimestre||'')!==FL.per)return false;}
  if(FL.cli&&String(x.client[F('id')])!==FL.cli)return false;if(FL.com&&String(o.commercial||'')!==FL.com)return false;return true;}
function listDoc(fam){var all=famRows(fam),L=sortRows(all.filter(matchF)),cnt={win:0,lost:0,run:0},sums={},mg=withMarge(),mT=0,mH=0,mNo=0;
  var rows=L.map(function(x){var o=x.offer,c=x.client,k=result(o),t=total(o),im=importance(c),p=prob(o);cnt[k]++;if(t.v!=null){sums[t.dev]=(sums[t.dev]||0)+t.v;}
    var ref='';try{ref=typeof offerReference==='function'?offerReference(c,o,x.index):'';}catch(e){globalThis.__mgtC&&globalThis.__mgtC(303,e)}ref=String(o.offerId||ref||'');
    var row=[String(c[F('name')]||''),im.level+(im.manual?' (manuel)':''),ref,frDate(o.sentDate||o.date||''),String(o.machine||o.type||''),String(o.commercial||''),RES[k],t.v==null?'':n2(t.v)+' '+(t.dev==='EUR'?'€':t.dev)];
    if(mg){var g=marge(o);if(g&&g.m!=null){mT+=g.m;mH+=g.ht||0;row.push(n2(g.m)+' €'+(g.sansPA?' *':''),g.ht?String(Math.round(g.m/g.ht*1000)/10).replace('.',',')+' %':'—');}else{mNo++;row.push('non calculable','—');}}
    return row.concat([k==='win'?'100 %':k==='lost'?'0 %':(p==null?'—':p+' %'),investLabel(o)||'non renseigné']);});
  var dec=cnt.win+cnt.lost,taux=dec?Math.round(cnt.win/dec*100)+' %':'—',tot=Object.keys(sums).map(function(d){return n2(sums[d])+' '+(d==='EUR'?'€':d);}).join(' + ')||'—';
  var lab={etat:{'':'toutes',win:'gagnées',lost:'perdues',run:'en cours'}[FL.etat],annee:FL.annee===''?'toutes':FL.annee==='-'?'non renseignée':FL.annee,per:FL.per||'toutes',cli:FL.cli?String((clientById(FL.cli)||{})[F('name')]||''):'tous',com:FL.com||'tous'};
  var cols=['Client','Importance','N° offre','Date','Objet','Commercial','État','Total HT'].concat(mg?['Marge','Taux']:[]).concat(['Évaluation','Investissement']);
  return {title:FAM[fam]+' — aperçu'+(mg?' avec marges':''),subtitle:'Situation au '+frDate(iso())+(mg?' · document interne (marges)':' · montants de vente uniquement'),banner:mg?'DOCUMENT INTERNE — contient les marges — NE PAS TRANSMETTRE AU CLIENT':'',file:(mg?'INTERNE_':'')+FAM[fam].replace(/\s+/g,'_')+'_apercu_'+iso(),landscape:true,sheet:FAM[fam],
    meta:[['Filtres','État : '+lab.etat+' · Année : '+lab.annee+' · Période : '+lab.per+' · Client : '+lab.cli+' · Commercial : '+lab.com],['Offres',L.length+' (gagnées '+cnt.win+' · perdues '+cnt.lost+' · en cours '+cnt.run+')'],['Taux de réussite',taux+' (gagnées / (gagnées + perdues))'],['Total HT',tot]].concat(mg?[['Marge totale',mH?n2(mT)+' € (taux '+String(Math.round(mT/mH*1000)/10).replace('.',',')+' %, sur les offres avec lignes d’articles'+(mNo?' ; '+mNo+' offre(s) sans lignes : non calculable':'')+')':'non calculable (aucune offre avec lignes d’articles)']]:[]).concat([['Contenu',mg?'Avec marges (document interne)':'Montants de vente uniquement'],['Classement','Importance du client (A, B, C), puis % de réussite']]),
    blocks:[{type:'table',main:true,cols:cols,rows:rows,widths:mg?[34,18,22,18,34,20,16,24,24,14,16,26]:[38,20,24,20,40,22,18,28,18,30],right:mg?[7,8,9]:[7],empty:'Aucune offre pour ces filtres.'}].concat(mg?[{type:'text',text:'Marge = total HT − coût d’achat des lignes d’articles (* : prix d’achat manquant sur une ligne). Offre sans lignes d’articles : marge non calculable.'}]:[]),
    note:L.length+' offre(s) · taux de réussite '+taux,generated:new Date().toLocaleDateString('fr-FR')+' à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}),user:who(),count:L.length};}
function filtersHtml(fam){var all=famRows(fam),ys={},cs={},cm={};all.forEach(function(x){var y=String(x.offer.investAnnee||'');if(y)ys[y]=1;cs[String(x.client[F('id')])]=String(x.client[F('name')]||'');if(x.offer.commercial)cm[String(x.offer.commercial)]=1;});
  var o=function(v,t,s){return '<option value="'+esc(v)+'"'+(v===s?' selected':'')+'>'+esc(t)+'</option>';},sel=function(id,l,k,opts){return '<label class="dpvFl" for="'+id+'"><span>'+l+'</span><select id="'+id+'" data-dpv-f="'+k+'">'+opts+'</select></label>';};
  return sel('oevFMode','Contenu','mode',o('ext','Sans marges',FL.mode)+(canExp()?o('int','Avec marges (document interne)',FL.mode):''))+sel('oevFEtat','État','etat',o('','Toutes',FL.etat)+o('win','Gagnées',FL.etat)+o('lost','Perdues',FL.etat)+o('run','En cours',FL.etat))
   +sel('oevFAn','Année d’investissement','annee',o('','Toutes',FL.annee)+Object.keys(ys).sort().map(function(y){return o(y,y,FL.annee);}).join('')+o('-','Non renseignée',FL.annee))
   +sel('oevFPer','Semestre / trimestre','per',o('','Tous',FL.per)+['S1','S2','T1','T2','T3','T4'].map(function(v){return o(v,v,FL.per);}).join(''))
   +sel('oevFCom','Commercial','com',o('','Tous',FL.com)+Object.keys(cm).sort().map(function(v){return o(v,v,FL.com);}).join(''))
   +sel('oevFCli','Client','cli',o('','Tous',FL.cli)+Object.keys(cs).sort(function(a,b){return cs[a].localeCompare(cs[b],'fr');}).map(function(v){return o(v,cs[v],FL.cli);}).join(''));}
function curFam(){try{return offresUIState&&offresUIState.view||'';}catch(e){return '';}}
function openPreview(fam){fam=fam||curFam();if(!FAM[fam]){MGT_DLG.informer('Ouvrez d’abord un onglet (Offres Morgan, Macpi ou Autres).');return null;}if(!window.MGT_DOCS||!MGT_DOCS.openDoc){MGT_DLG.informer('Module d’aperçu indisponible.');return null;}
  return MGT_DOCS.openDoc({make:function(){return listDoc(fam);},filtersHtml:function(){return filtersHtml(fam);},onFilter:function(k,v){FL[k]=v;if(k==='mode'){var s=$('oevMode');if(s)s.value=v;}}});}
async function exportFam(fmt,fam){fam=fam||curFam();if(!FAM[fam])return null;try{return await MGT_DOCS.exportDoc(listDoc(fam),fmt);}catch(e){MGT_DLG.informer('Export impossible : '+e.message);return null;}}
var IC={eye:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>'};
function decorateBar(){var bar=$('offresFamilyBar');if(!bar||$('oevBarTools'))return;var g=document.createElement('div');g.id='oevBarTools';g.className='oevBarTools';g.setAttribute('role','group');g.setAttribute('aria-label','Aperçu et export de la liste des offres');
  g.innerHTML='<label class="oevModeL" for="oevMode"><span class="oevSr">Contenu de l’aperçu et des exports</span><select id="oevMode" title="Contenu de l’aperçu et des exports"><option value="ext">Sans marges</option><option value="int">Avec marges (interne)</option></select></label>'
   +'<button type="button" class="secondary oevTool oevEye" data-oev-tool="view" title="Aperçu de la liste des offres (selon le contenu choisi)">'+IC.eye+'<span>Aperçu</span></button>'
   +'<button type="button" class="secondary oevTool" data-oev-tool="pdf" title="Exporter la liste en PDF (selon le contenu choisi)">PDF</button><button type="button" class="secondary oevTool" data-oev-tool="docx" title="Exporter la liste en Word (selon le contenu choisi)">Word</button><button type="button" class="secondary oevTool" data-oev-tool="xlsx" title="Exporter la liste en Excel (selon le contenu choisi)">Excel</button>';
  bar.appendChild(g);syncMode();}
function syncMode(){var s=$('oevMode');if(!s)return;var ok=canExp(),o=s.querySelector('[value="int"]');o.disabled=!ok;if(!ok)FL.mode='ext';s.value=FL.mode;}
document.addEventListener('change',function(e){if(e.target&&e.target.id==='oevMode'){FL.mode=e.target.value==='int'&&canExp()?'int':'ext';e.target.value=FL.mode;}},true);
document.addEventListener('mgt-crm-user-ready',function(){try{syncMode();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(304,e)}});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-oev-tool]');if(!b)return;e.preventDefault();e.stopPropagation();syncMode();var t=b.getAttribute('data-oev-tool');if(t==='view')openPreview();else exportFam(t);},true);

/* =================== observation =================== */
var tm=null;new MutationObserver(function(){clearTimeout(tm);tm=setTimeout(function(){try{decorateEdit();}catch(e){console.warn('[EVAL OFFRES] modifier',e);}try{decorateNew();}catch(e){console.warn('[EVAL OFFRES] ajouter',e);}
  try{decorateCards();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(305,e)}try{decorateBar();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(306,e)}try{decorateClient();}catch(e){console.warn('[EVAL OFFRES] fiche',e);}},60);}).observe(document.body,{childList:true,subtree:true});
window.MGT_OFFRES_EVAL={version:VERSION,result:result,prob:prob,investLabel:investLabel,semOf:semOf,importance:importance,listDoc:listDoc,openPreview:openPreview,exportFam:exportFam,filters:FL,family:family,writeFields:writeFields};
})();
