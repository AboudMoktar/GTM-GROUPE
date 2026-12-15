/* =====================================================================
   MGT CRM V4.7.1_A11 — FACTURATION : APERÇU D'UNE FACTURE (registre)
   Plan validé le 03/12/2026 (« Ok pour le plan A11, retirez tout le bloc des conditions »).
   - Icône « Aperçu » sur chaque facture du registre (ajoutée par le registre lui-même).
   - Document : la mise en page de la facture proforma (MGT_PROFORMA, option « facture ») :
     titre « Facture en EUR N° … », sans colonne « Dispo. », sans disponibilité, sans bloc des conditions ;
     Acompte = montant payé, Solde dû = reste à payer. Jamais de prix d'achat ni de marge (non transmis).
   - Lecture seule : rien n'est enregistré (ni numéro, ni données, ni Supabase).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.1_A11';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function F(k){try{return fields[k];}catch(e){return k;}}
function num(v){if(v==null||v==='')return null;var n=Number(String(v).replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:null;}
function safeName(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60)||'facture';}
var TYPES={MACHINE:'Machines',PIECE:'Pièces',INTERVENTION:'Services',COMMISSION:'Commission',FORMATION:'Formation',AUTRE:'Autre'};
function clients(){return (typeof CLIENTS!=='undefined'&&CLIENTS)||[];}

/* ---------- modèle du document (sans prix d'achat ni marge) ---------- */
function modele(cid,fid){
  var c=clients().find(function(x){return String(x[F('id')])===String(cid);}); if(!c) throw new Error('client introuvable');
  var f=(Array.isArray(c.Factures)?c.Factures:[]).find(function(x){return String(x.id)===String(fid);}); if(!f) throw new Error('facture introuvable');
  var LN=window.MGT_LINES, src=Array.isArray(f.lignes)?f.lignes:[];
  var lines=src.map(function(l){var t=LN.calcLine(l);return {reference:String(l.reference||''),designation:String(l.designation||''),quantite:num(l.quantite),prixVente:num(l.prixVente),remise:num(l.remise)||0,total:t.total};});
  var T=LN.calcTotals(src), detail=lines.length>0, type=TYPES[String(f.type||'').toUpperCase()]||String(f.type||'Facture');
  var m={numero:String(f.number||''),date:String(f.date||''),objet:type,type:type,devise:String(f.devise||'EUR'),detail:detail,pos:null,lines:lines,
    client:{nom:String(c[F('name')]||'Client'),ville:String(c[F('city')]||''),region:String(c[F('region')]||'')},
    totals:{totalHT:detail?T.totalHT:(num(f.amount)||0),remises:detail?T.remiseTotale:0}};
  var P=window.MGT_PROFORMA, soc=(P&&P.tpl&&P.tpl().societe)||{};
  var paye=num(f.paid);
  var d={facture:true,filigrane:'COPIE INTERNE',numero:m.numero,reference:String(f.offreOrigine&&f.offreOrigine.offerId||''),codeClient:String(cid),clientAdresse:m.client.ville,clientVille:m.client.region,
    cachet:true,date:m.date,modeReglement:String(f.modeReglement||''),remarque:'',acompte:paye==null?0:paye,colis:'',poids:'',dispo:{},societe:JSON.parse(JSON.stringify(soc))};
  delete d.societe.cachet;
  return {m:m,d:d,f:f,c:c};
}

/* ---------- fenêtre ---------- */
var M=document.createElement('div'); M.id='fpvModal'; M.className='fpvModal'; M.hidden=true; M.setAttribute('role','dialog'); M.setAttribute('aria-modal','true'); M.setAttribute('aria-labelledby','fpvTitle');
M.innerHTML='<div class="fpvBox"><div class="fpvHead"><div class="fpvHt"><div class="fpvEy">Facturation · aperçu</div><h2 id="fpvTitle">Facture</h2><div class="fpvSub" id="fpvSub"></div></div>'
  +'<div class="fpvBtns"><span class="fpvNote" id="fpvNote" aria-live="polite"></span><button type="button" class="primary" data-fpv="pdf">Exporter en PDF</button><button type="button" class="secondary" data-fpv="print">Imprimer</button><button type="button" class="secondary" data-fpv="close" aria-label="Fermer l’aperçu">Fermer</button></div></div>'
  +'<iframe id="fpvFrame" class="fpvFrame" title="Aperçu de la facture"></iframe></div>';
document.body.appendChild(M);
var cur=null, last=null;
function open(cid,fid){
  var P=window.MGT_PROFORMA; if(!P){MGT_DLG.informer('Aperçu impossible : moteur de mise en page indisponible.');return null;}
  try{cur=modele(cid,fid);}catch(e){MGT_DLG.informer('Aperçu impossible : '+e.message+'.');return null;}
  last=document.activeElement;
  $('fpvTitle').textContent='Facture '+(cur.m.numero||'')+' — '+cur.m.client.nom;
  $('fpvSub').textContent='Document client : sans prix d’achat ni marge. Rien n’est enregistré.';
  $('fpvNote').textContent='';
  $('fpvFrame').srcdoc=P.html(cur.m,cur.d);
  M.hidden=false; document.body.classList.add('fpvOpen');
  setTimeout(function(){try{M.querySelector('[data-fpv="pdf"]').focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(451,e)}},30);
  return {numero:cur.m.numero,client:cur.m.client.nom};
}
function close(){if(M.hidden)return; M.hidden=true; document.body.classList.remove('fpvOpen'); $('fpvFrame').srcdoc=''; cur=null; if(last&&last.focus)try{last.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(452,e)}}
function nomFichier(){return 'Facture_'+safeName(cur.m.numero||'sans_numero')+'_'+safeName(cur.m.client.nom)+'.pdf';}
function pdf(){if(!cur)return null; var n=nomFichier(); window.MGT_PROFORMA.pdfDoc(cur.m,cur.d).save(n); $('fpvNote').textContent='PDF exporté : '+n; return n;}
M.addEventListener('click',function(e){
  if(e.target===M){close();return;}
  var b=e.target.closest('[data-fpv]'); if(!b) return; var v=b.getAttribute('data-fpv');
  if(v==='close') close();
  else if(v==='pdf'){try{pdf();}catch(err){MGT_DLG.informer('Export PDF impossible : '+err.message);}}
  else if(v==='print'){try{var f=$('fpvFrame'); f.contentWindow.focus(); f.contentWindow.print();}catch(err){MGT_DLG.informer('Impression impossible : '+err.message);}}
});
M.addEventListener('keydown',function(e){
  if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close();return;}
  if(e.key==='Tab'){var f=[].slice.call(M.querySelectorAll('button,iframe')).filter(function(x){return !x.hidden&&x.offsetParent!==null;}); if(!f.length)return; var a=f[0], z=f[f.length-1];
    if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();} else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}
},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!M.hidden){e.stopPropagation();e.preventDefault();close();}},true);
$('fpvFrame').addEventListener('load',function(){try{var d=this.contentDocument; if(d&&!d.__fpvKey){d.__fpvKey=1; d.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();close();}});}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(453,e)}});

window.MGT_FACTURE_APERCU={version:VERSION,open:open,close:close,pdf:pdf,modele:modele,state:function(){return cur?{numero:cur.m.numero,client:cur.m.client.nom,lignes:cur.m.lines.length,totalHT:cur.m.totals.totalHT,acompte:cur.d.acompte}:null;}};
})();
