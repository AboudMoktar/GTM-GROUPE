(function(){
 const months=['JANV','FEVR','MARS','AVRIL','MAI','JUIN','JUILLET','AOUT','SEPT','OCTO','NOV','DECE'];
 const types=['COMMISSION','PIECE','INTERVENTION','MACHINE','FORMATION','AUTRE'];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const amount=n=>mgtNombreFr(Number(n||0),3);
 const clientName=c=>String(c[fields.name]||'Sans nom');
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const factures=()=>CLIENTS.flatMap(c=>(Array.isArray(c.Factures)?c.Factures:[]).map(f=>({...f,clientId:String(c[fields.id]),clientName:clientName(c)})));
 const HISTORIQUE_2026=[]; /* historique 2026 déjà importé dans la base : retiré du code (dépôt public) */
 const IMPORT_ALIASES={
   'djo':'djo', 'enfavet':'enfavet', 'lafprom':'lafprom', 'ditex':'ditex', 'gadh':'gadh',
   'faitplast':'fait plast', 'art martin':'art martin', 'ifce':'ifce doga', 'denim house':'denim house',
   'coupe inter':'coupe inter','janssen tunisie':'janssen tunisie','morgan':'morgan','mmgt':'mmgt','kadetex':'kadetex',
   'seaqueen':'seaqueen','famatex':'famatex','fbc':'fbc','sartex':'sartex','altutex':'altutex','slena':'slenna',
   'denim authority':'denim authority','apparelwork':'apparelwork','tek trend':'tek trend','sabrina':'sabrina',
   'sabrinco':'sabrinco','jc2s':'jc2s','mahdco':'mahdco'
 };
 function resolveBillingClient(source){
   const s=norm(source), alias=norm(IMPORT_ALIASES[s]||'');
   let exact=CLIENTS.find(c=>norm(clientName(c))===s|| (alias&&norm(clientName(c))===alias));
   if(exact)return exact;
   const candidates=CLIENTS.filter(c=>{const n=norm(clientName(c)); return (s&&n&&(n.includes(s)||s.includes(n)))||(alias&&n&&(n.includes(alias)||alias.includes(n)));});
   if(candidates.length===1)return candidates[0];
   return null;
 }
 async function importBillingHistory2026(){
   if(!CLIENTS.length)return {added:0,duplicates:0,unmatched:[]};
   const existingNumbers=new Set(factures().map(f=>String(f.number||'').trim()).filter(Boolean));
   const byClient=new Map(); const unmatched=[]; let added=0,duplicates=0;
   HISTORIQUE_2026.forEach(src=>{
     const num=String(src.number||'').trim();
     if(!num)return;
     if(existingNumbers.has(num)){duplicates++;return;}
     const c=resolveBillingClient(src.sourceClient);
     if(!c){unmatched.push(src);return;}
     const cid=String(c[fields.id]);
     if(!byClient.has(cid))byClient.set(cid,{client:c,list:Array.isArray(c.Factures)?c.Factures.slice():[]});
     const bucket=byClient.get(cid);
     if(bucket.list.some(f=>String(f.number||'').trim()===num)){duplicates++;return;}
     bucket.list.push({id:'FAC-2026-'+num,number:num,date:src.date,amount:Number(src.amount||0),paid:0,type:types.includes(src.type)?src.type:'AUTRE',status:'Impayée',note:'Import historique Excel LETTRAGE CLIENT 2026 — paiement non renseigné individuellement dans le fichier source.',source:'Excel LETTRAGE CLIENT 2026',updatedAt:new Date().toISOString()});
     existingNumbers.add(num); added++;
   });
   for(const [cid,b] of byClient){
     const result=await dm.updateClient(cid,{Factures:b.list});
     if(result){;}
   }
   if(added)await rebuildClientCache();
   window.billingImport2026={added,duplicates,unmatched:unmatched.map(x=>x.sourceClient)};
   return window.billingImport2026;
 }
 function initBilling(){
  const sel=document.getElementById('billClient'),filter=document.getElementById('billingClient'); if(!sel||!filter)return;
  const opts=CLIENTS.slice().sort((a,b)=>clientName(a).localeCompare(clientName(b),'fr')).map(c=>`<option value="${esc(c[fields.id])}">${esc(clientName(c))}</option>`).join('');
  sel.innerHTML='<option value="">Sélectionner un client</option>'+opts;filter.innerHTML='<option value="">Tous les clients</option>'+opts;
  document.getElementById('billDate').value=new Date().toISOString().slice(0,10);renderBilling();
 }
 function setBillingTab(tab){
  document.querySelectorAll('[data-billing-view]').forEach(v=>v.hidden=v.getAttribute('data-billing-view')!==tab);
  document.querySelectorAll('[data-billing-tab]').forEach(b=>{const on=b.getAttribute('data-billing-tab')===tab;b.classList.toggle('active',on);b.classList.toggle('secondary',!on);});
 }
 function renderBilling(){
  const yr=document.getElementById('billingYear')?.value||'2026', cl=document.getElementById('billingClient')?.value||'', q=(document.getElementById('billingSearch')?.value||'').toLowerCase();
  renderDashboardCA('billingCaDashboard');
  const all=factures(), selected=all.filter(f=>(yr==='all'||String(f.date||'').slice(0,4)===yr)&&(!cl||f.clientId===cl)&&(!q||[f.number,f.clientName,f.type,f.status].join(' ').toLowerCase().includes(q)));
  const sum=arr=>arr.reduce((n,f)=>n+Number(f.amount||0),0), paid=arr=>arr.reduce((n,f)=>n+Number(f.paid||0),0);
  document.getElementById('billingStats').innerHTML=[['Facturé',sum(selected)],['Encaissé',paid(selected)],['Reste à encaisser',sum(selected)-paid(selected)],['Factures',selected.length]].map((x,i)=>`<div style="padding:13px;border:1px solid var(--line);border-radius:10px"><small style="color:var(--muted)">${x[0]}</small><div style="font-size:20px;font-weight:700;margin-top:5px">${i===3?x[1]:amount(x[1])}</div></div>`).join('');
  const rows=document.getElementById('billingRows'); rows.innerHTML=selected.sort((a,b)=>{const na=String(a.number||'').match(/(\d+)$/),nb=String(b.number||'').match(/(\d+)$/);const ia=na?Number(na[1]):Infinity,ib=nb?Number(nb[1]):Infinity;return ia-ib||String(a.number||'').localeCompare(String(b.number||''),'fr');}).map(f=>{const unpaid=Math.max(0,Number(f.amount||0)-Number(f.paid||0))>0.0005||norm(f.status||'').includes('impay');return `<tr class="${unpaid?'billingInvoiceRow unpaid':''}"><td>${esc(f.number)}</td><td>${esc(f.date)}</td><td><button type="button" class="textBtn" onclick="openBillingClient('${esc(f.clientId)}')">${esc(f.clientName)}</button></td><td>${amount(f.amount)}</td><td>${esc(f.type)}</td><td>${amount(f.paid)}</td><td>${amount(Number(f.amount||0)-Number(f.paid||0))}</td><td>${esc(f.status||'Impayée')}</td><td><button type="button" class="secondary" onclick="editBillingInvoice('${esc(f.clientId)}','${esc(f.id)}')">Modifier</button></td></tr>`;}).join('')||'<tr><td colspan="9">Aucune facture pour cette sélection.</td></tr>';
  const clients=CLIENTS.slice().sort((a,b)=>clientName(a).localeCompare(clientName(b),'fr')).filter(c=>(!cl||String(c[fields.id])===cl)&&(!q||clientName(c).toLowerCase().includes(q)||(c.Factures||[]).some(f=>[f.number,f.type,f.status].join(' ').toLowerCase().includes(q))));
  const visible=[];
  clients.forEach(c=>{const fs=(c.Factures||[]).filter(f=>yr==='all'||String(f.date||'').slice(0,4)===yr);const monthly=months.map((m,i)=>{const monthInvoices=fs.filter(f=>Number(String(f.date||'').slice(5,7))===i+1);const total=sum(monthInvoices);const unpaid=monthInvoices.some(f=>Math.max(0,Number(f.amount||0)-Number(f.paid||0))>0.0005||norm(f.status||'').includes('impay'));return {total,unpaid};});const sums=monthly.map(x=>x.total);const totalBilled=sum(fs);const outstanding=totalBilled-paid(fs);visible.push({c,fs,monthly,sums,totalBilled,outstanding});});
  visible.filter(r=>r.totalBilled>0.0005);
  const filteredVisible=visible.filter(r=>r.totalBilled>0.0005);
  filteredVisible.sort((a,b)=>b.totalBilled-a.totalBilled||clientName(a.c).localeCompare(clientName(b.c),'fr'));
  document.getElementById('billingMonthlyRows').innerHTML=filteredVisible.map(r=>`<tr><td><button type="button" class="textBtn" onclick="openBillingClient('${esc(r.c[fields.id])}')">${esc(clientName(r.c))}</button></td>${r.monthly.map(x=>`<td class="billingMonthCell${x.unpaid?' has-unpaid':''}">${x.total?amount(x.total):'—'}</td>`).join('')}<td><b class="billingBalance is-total">${amount(r.totalBilled)}</b></td></tr>`).join('')||'<tr><td colspan="14">Aucun client avec un solde total supérieur à zéro pour cette sélection.</td></tr>';
  const totals=months.map((m,i)=>filteredVisible.reduce((n,r)=>n+r.sums[i],0)); const totalOverall=filteredVisible.reduce((n,r)=>n+r.totalBilled,0);
  document.getElementById('billingMonthlyFoot').innerHTML=`<tr style="font-weight:800;background:rgba(22,119,232,.08)"><td>TOTAL MOIS</td>${totals.map(n=>`<td>${n?amount(n):'—'}</td>`).join('')}<td>${amount(totalOverall)}</td></tr>`;
  const st=document.getElementById('billingImportStatus'); const imp=window.billingImport2026; if(st)st.textContent=imp?`Historique Excel : ${imp.added} facture(s) importée(s)${imp.unmatched.length?` · ${imp.unmatched.length} non reliée(s)`:''}`:'';
 }
 window.openBillingClient=id=>{const c=CLIENTS.find(x=>String(x[fields.id])===String(id));if(!c)return;openModule('clients');state.selected=c;state.edit=false;setTimeout(()=>{if(typeof renderDetail==='function')renderDetail(c);},80);};
 const editBillingInvoiceBase=(cid,fid)=>{ /* V4.7.1_A9 : fonction d’origine ; window.editBillingInvoice est défini plus bas */const c=CLIENTS.find(x=>String(x[fields.id])===String(cid));const f=(c?.Factures||[]).find(x=>String(x.id)===String(fid));if(!c||!f)return;document.getElementById('billingForm').dataset.client=cid;document.getElementById('billingForm').dataset.invoice=fid;document.getElementById('billingModalTitle').textContent='Modifier la facture';document.getElementById('billNumber').value=f.number||'';document.getElementById('billDate').value=f.date||'';document.getElementById('billClient').value=cid;document.getElementById('billAmount').value=f.amount||0;document.getElementById('billType').value=f.type||'PIECE';document.getElementById('billPaid').value=f.paid||0;document.getElementById('billStatus').value=f.status||'Impayée';document.getElementById('billNote').value=f.note||'';document.getElementById('billingModal').hidden=false;};
 document.getElementById('billingAddBtn')?.addEventListener('click',()=>{const form=document.getElementById('billingForm');form.reset();delete form.dataset.client;delete form.dataset.invoice;document.getElementById('billDate').value=new Date().toISOString().slice(0,10);document.getElementById('billingModalTitle').textContent='Ajouter une facture';document.getElementById('billingModal').hidden=false;});
 ['billingCloseBtn','billingCancelBtn'].forEach(id=>document.getElementById(id)?.addEventListener('click',()=>document.getElementById('billingModal').hidden=true));
 document.querySelectorAll('[data-billing-tab]').forEach(b=>b.addEventListener('click',()=>setBillingTab(b.getAttribute('data-billing-tab'))));
 document.getElementById('billingForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,cid=String(document.getElementById('billClient').value),c=CLIENTS.find(x=>String(x[fields.id])===cid);if(!c){alert('Veuillez sélectionner un client existant.');return;}const amt=Number(document.getElementById('billAmount').value),pd=Number(document.getElementById('billPaid').value||0);if(!Number.isFinite(amt)||amt<0||!Number.isFinite(pd)||pd<0||pd>amt){alert('Vérifiez les montants : le payé doit être compris entre 0 et le total.');return;}const list=Array.isArray(c.Factures)?c.Factures.slice():[],fid=form.dataset.invoice;const old=fid?list.findIndex(x=>String(x.id)===fid):-1;const obj={id:fid||('FAC-'+Date.now()+'-'+Math.random().toString(36).slice(2,7)),number:document.getElementById('billNumber').value.trim(),date:document.getElementById('billDate').value,amount:amt,paid:pd,type:document.getElementById('billType').value,status:document.getElementById('billStatus').value,note:document.getElementById('billNote').value.trim(),updatedAt:new Date().toISOString()};if(!obj.number){alert('Le numéro de facture est obligatoire.');return;}if(old>=0)list[old]=obj;else list.push(obj);const result=await dm.updateClient(cid,{Factures:list});if(!result){alert('La facture n’a pas pu être enregistrée.');return;};await rebuildClientCache();document.getElementById('billingModal').hidden=true;initBilling();if(typeof toast==='function')toast('Facture enregistrée dans la fiche client.');});
 ['billingSearch','billingYear','billingClient'].forEach(id=>document.getElementById(id)?.addEventListener(id==='billingSearch'?'input':'change',renderBilling));
 MODULES.billing={id:'billing',label:'Facturation & Lettrage',crumbs:['Facturation & Lettrage'],view:'billing',open:initBilling};
 document.querySelectorAll('[data-module="billing"]').forEach(b=>b.addEventListener('click',()=>openModule('billing')));
 /* V4.7.1_A9 (regroupement) : une seule fonction ; les modules ajoutent leurs traitements dans ces listes, dans l'ordre de chargement */
  window.MGT_FACTURATION={version:'V4.7.1_A9',apres:[],apresEdition:[]};
  window.renderBillingModule=function(){const r=renderBilling.apply(this,arguments);const L=window.MGT_FACTURATION.apres;for(let i=0;i<L.length;i++)L[i].call(this);return r;};
  window.editBillingInvoice=function(cid,fid){const r=editBillingInvoiceBase.apply(this,arguments);const L=window.MGT_FACTURATION.apresEdition;for(let i=0;i<L.length;i++)L[i].call(this,cid,fid);return r;};
 window.importBillingHistory2026=importBillingHistory2026;
})();
