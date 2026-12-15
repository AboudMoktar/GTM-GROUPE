/* =====================================================================
   MGT CRM V4.6.9V1 — OFFRES MACHINE : DECOMPOSITION EN POS (POS.1, POS.2, ...)
   - Offres de type « Machine » : les lignes sont saisies par blocs POS (une machine et ses
     accessoires par POS), chacun avec son titre, ses lignes (recherche Listing, prix figes)
     et son sous-total (vente, achat, marge, taux). Total de l'offre = somme des POS.
   - Une ligne peut etre deplacee d'une POS a l'autre ; une POS peut etre supprimee.
   - Donnees : chaque ligne garde son numero de POS (champ pos) ; l'offre garde les titres
     (positions = [{n, titre}]). Une offre machine sans POS s'affiche en POS.1 ; elle n'est
     reecrite que si on la modifie. Offres Pieces / Service : tableau simple inchange.
   - Mise en oeuvre : les editeurs existants (Modifier / Ajouter une offre) gardent la meme
     interface (getLines, totals, ...), qui rassemble les lignes de toutes les POS.
   ===================================================================== */
(function(){
'use strict';
var API=window.MGT_OFFERS_LINES, LN=window.MGT_LINES;
if(!API||!LN||!API.editEditor||!API.newEditor){console.error('[OFFRES POS V4.6.9V1] dependances absentes');return;}
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nrm(v){return String(v==null?'':v).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();}
function isMachine(v){return nrm(v).indexOf('machine')>=0;}
var money=LN.money; var uid=0;
function pct(n){return n==null?'—':String(n).replace('.',',')+' %';}

function Manager(key){
  var E=key==='edit'?API.editEditor:API.newEditor, box=API.boxes&&API.boxes[key], orig={}, on=false, ro=false, blocks=[];
  ['getLines','rawLines','totals','validate','setLines','setReadOnly','clearSearch'].forEach(function(k){orig[k]=E[k];});
  var wrap=document.createElement('div'); wrap.className='offPos'; wrap.id=key==='edit'?'offrePosBox':'offreNewPosBox'; wrap.hidden=true;
  wrap.innerHTML='<div class="offPosIntro"><b>Offre machine : décomposition en POS</b><span>Une POS par machine, avec ses accessoires. Le total de l’offre additionne toutes les POS.</span></div><div class="offPosList"></div>'
    +'<div class="offPosAddRow"><button type="button" class="lnBtn primary offPosAdd">+ Ajouter une POS</button></div><div class="offPosGrand" aria-live="polite"></div>';
  var list=wrap.querySelector('.offPosList');
  function place(){if(box&&box.parentNode&&wrap.parentNode!==box.parentNode) box.parentNode.insertBefore(wrap,box.nextSibling);}
  function typeValue(){var el=key==='edit'?document.querySelector('#offreEditBody [data-offer-field="type"]'):$('newOfferType'); return el?el.value:'';}
  function ctxPositions(){if(key!=='edit') return null; var c=API.ctx&&API.ctx(); return c&&c.offer&&Array.isArray(c.offer.positions)?c.offer.positions:null;}
  function sync(){try{(key==='edit'?API.syncEdit:API.syncNew)();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(251,e)}}
  function addBlock(titre,lines){
    var b={el:document.createElement('section')}; b.el.className='offPosBlock'; var id='offPos'+key+(++uid);
    b.el.innerHTML='<div class="offPosHead"><b class="offPosN"></b><label class="offPosT"><span class="offPosSr">Titre de la POS</span><input type="text" class="offPosTitle" maxlength="120" placeholder="Machine de la POS (ex. MACPI 162.02)"></label>'
      +'<button type="button" class="lnBtn offPosDel">Supprimer la POS</button></div><div class="offPosEd"></div>'
      +'<div class="offPosFoot"><span class="offPosSum"></span><label class="offPosMoveL"><span class="offPosSr">Déplacer une ligne</span><select class="offPosMove"></select></label></div>';
    b.inp=b.el.querySelector('.offPosTitle'); b.inp.value=titre||'';
    b.ed=LN.createEditor(b.el.querySelector('.offPosEd'),{prefix:id,onChange:function(){refresh();sync();}});
    b.ed.setLines(lines||[]); b.ed.setReadOnly(ro);
    b.inp.addEventListener('input',function(){refresh();});
    blocks.push(b); list.appendChild(b.el); return b;
  }
  function clear(){blocks.forEach(function(b){b.el.remove();}); blocks=[];}
  function idx(b){return blocks.indexOf(b);}
  function lab(l,i){return ((l.reference?l.reference+' — ':'')+(l.designation||('Ligne '+(i+1)))).slice(0,70);}
  function refresh(){
    if(!on) return;
    blocks.forEach(function(b,i){
      b.el.querySelector('.offPosN').textContent='POS.'+(i+1);
      b.inp.setAttribute('aria-label','Titre de la POS.'+(i+1));
      var t=b.ed.totals(), raw=b.ed.rawLines();
      b.el.querySelector('.offPosSum').innerHTML='<b>Total POS.'+(i+1)+' HT '+money(t.totalHT)+'</b><span class="lnInt"> · Achat '+money(t.cout)+' · Marge '+money(t.marge)+' · Taux '+pct(t.tauxMarge)+(t.sansPrixAchat?' · '+t.sansPrixAchat+' ligne(s) sans prix d’achat':'')+(t.services?' · '+t.services+' service(s) hors marge':'')+'</span>';
      var opts='<option value="">Déplacer une ligne vers une autre POS…</option>';
      raw.forEach(function(l,li){blocks.forEach(function(o,j){if(j!==i) opts+='<option value="'+li+'|'+j+'">'+esc(lab(l,li))+' → POS.'+(j+1)+'</option>';});});
      var sel=b.el.querySelector('.offPosMove'); sel.innerHTML=opts; sel.disabled=ro||blocks.length<2||!raw.length; sel.closest('.offPosMoveL').hidden=blocks.length<2;
      var del=b.el.querySelector('.offPosDel'); del.hidden=ro||blocks.length<2; b.inp.readOnly=ro;
    });
    wrap.querySelector('.offPosAdd').hidden=ro;
    var T=LN.calcTotals(rawAll());
    wrap.querySelector('.offPosGrand').innerHTML='<span>Total de l’offre ('+blocks.length+' POS) : <b>'+money(T.totalHT)+' HT</b></span><span class="lnInt">Achat '+money(T.cout)+' · Marge '+money(T.marge)+' · Taux '+pct(T.tauxMarge)+'</span>';
  }
  function rawAll(){var out=[]; blocks.forEach(function(b,i){b.ed.rawLines().forEach(function(l){out.push(Object.assign({},l,{pos:i+1}));});}); return out;}
  function load(lines,positions){
    clear(); lines=lines||[]; positions=Array.isArray(positions)?positions:[];
    var max=1; lines.forEach(function(l){var p=Number(l.pos); if(Number.isInteger(p)&&p>max) max=p;});
    var n=Math.max(max,positions.length,1);
    for(var i=1;i<=n;i++){var ti=positions[i-1]&&positions[i-1].titre||''; addBlock(ti,lines.filter(function(l){var p=Number(l.pos); return (Number.isInteger(p)&&p>=1?p:1)===i;}));}
    refresh();
  }
  function setOn(v,lines,positions){
    place(); on=!!v; if(box) box.hidden=on; wrap.hidden=!on;
    if(on){ orig.setLines([]); load(lines,positions); }
    else { clear(); orig.setLines((lines||[]).map(function(l){var o=Object.assign({},l); delete o.pos; return o;})); }
  }
  /* interface des editeurs existants : toutes les POS rassemblees */
  E.getLines=function(){if(!on) return orig.getLines(); var out=[]; blocks.forEach(function(b,i){b.ed.getLines().forEach(function(l){l.pos=i+1; out.push(l);});}); return out;};
  E.rawLines=function(){return on?rawAll():orig.rawLines();};
  E.totals=function(){return on?LN.calcTotals(rawAll()):orig.totals();};
  E.validate=function(){if(!on) return orig.validate(); var e=[]; blocks.forEach(function(b,i){b.ed.validate().forEach(function(x){e.push('POS.'+(i+1)+' — '+x);});}); return e;};
  E.setLines=function(lines){var m=isMachine(typeValue()); if(m) setOn(true,lines,ctxPositions()); else {if(on) setOn(false,[]); orig.setLines(lines);}};
  E.setReadOnly=function(v){ro=!!v; orig.setReadOnly(v); blocks.forEach(function(b){b.ed.setReadOnly(ro);}); refresh();};
  E.clearSearch=function(){orig.clearSearch(); blocks.forEach(function(b){b.ed.clearSearch();});};
  wrap.addEventListener('click',async function(e){
    var t=e.target;
    if(t.closest('.offPosAdd')){var b=addBlock('',[]); refresh(); try{b.inp.focus();}catch(x){globalThis.__mgtC&&globalThis.__mgtC(252,x)} return;}
    var d=t.closest('.offPosDel'); if(d){var b2=blocks.find(function(b){return b.el.contains(d);}); if(!b2||blocks.length<2) return; var i=idx(b2), n=b2.ed.rawLines().length;
      if(n&&!await MGT_DLG.confirmer('Supprimer la POS.'+(i+1)+(b2.inp.value?' « '+b2.inp.value+' »':'')+' et ses '+n+' ligne(s) ?')) return;
      b2.el.remove(); blocks.splice(i,1); refresh(); sync(); return;}
  });
  wrap.addEventListener('change',function(e){var s=e.target.closest('.offPosMove'); if(!s||!s.value) return; var b=blocks.find(function(x){return x.el.contains(s);}); var p=s.value.split('|'), li=Number(p[0]), to=blocks[Number(p[1])]; if(!b||!to) return;
    var src=b.ed.rawLines(), l=src[li]; if(!l) return; src.splice(li,1); b.ed.setLines(src); to.ed.setLines(to.ed.rawLines().concat([l])); refresh(); sync(); say('Ligne déplacée vers la POS.'+(Number(p[1])+1)+'.');});
  /* changement du type de l'offre */
  function onType(){var m=isMachine(typeValue()); if(m===on) return;
    if(m){var cur=orig.rawLines(); setOn(true,cur,null); sync(); return;}
    if(blocks.length>1){MGT_DLG.confirmer('L’offre n’est plus de type « Machine » : les '+blocks.length+' POS seront regroupées en un seul tableau de lignes. Continuer ?').then(function(ok){if(!on)return;if(!ok){var el=key==='edit'?document.querySelector('#offreEditBody [data-offer-field="type"]'):$('newOfferType'); if(el){var mv=[].slice.call(el.options||[]).find(function(o){return isMachine(o.value);}); if(mv) el.value=mv.value;} return;} if(isMachine(typeValue()))return; setOn(false,rawAll()); sync();}); return;}
    setOn(false,rawAll()); sync();}
  document.addEventListener('change',function(e){var t=e.target; if(key==='edit'&&t.matches&&t.matches('#offreEditBody [data-offer-field="type"]')) onType(); if(key==='new'&&t.id==='newOfferType') onType();});
  return {key:key,isOn:function(){return on;},positions:function(){if(!on) return null; return blocks.map(function(b,i){return {n:i+1,titre:b.inp.value.trim()};});},blocks:function(){return blocks;},refresh:refresh};
}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(253,e)}}
var M={edit:Manager('edit'),'new':Manager('new')};
window.MGT_OFFERS_POS={version:'V4.6.9V1',isMachine:isMachine,
  positions:function(k){var m=M[k]; return m&&m.isOn()?m.positions():null;},
  isOn:function(k){return !!(M[k]&&M[k].isOn());},managers:M};
})();
