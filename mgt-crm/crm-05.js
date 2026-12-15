(function(){
  'use strict';
  function money45(n){try{return typeof amount==='function'?amount(n):mgtNombreFr(Number(n||0),2)+' €';}catch(e){return (Number(n||0).toFixed(2)+' €');}}
  // Calculé une seule fois par client et par affichage (voir « Accélération des écrans » en
  // fin de fichier) : cette fonction est appelée à chaque comparaison des tris de l'écran.
  function client45Stats(c){
    const t=typeof window.__mgtTache==='function'?window.__mgtTache():null;
    if(!t||!c||typeof c!=='object')return client45StatsCalcul(c);
    if(t.s45.has(c))return t.s45.get(c);
    const v=client45StatsCalcul(c);t.s45.set(c,v);return v;
  }
  function client45StatsCalcul(c){
    const fs=Array.isArray(c.Factures)?c.Factures:[];
    const f26=fs.filter(f=>String(f.date||'').slice(0,4)==='2026');
    const ca=f26.reduce((s,f)=>s+Number(f.amount||0),0);
    const paid=f26.reduce((s,f)=>s+Number(f.paid||0),0);
    const balance=Math.max(0,ca-paid);
    const machines=typeof validMachines==='function'?validMachines(c).length:Array.isArray(c.Machines)?c.Machines.length:0;
    const visits=typeof validVisits==='function'?validVisits(c).length:Array.isArray(c.Visites)?c.Visites.length:0;
    const offers=typeof validOffers==='function'?validOffers(c):Array.isArray(c.Offres)?c.Offres:[];
    const activeOffers=offers.filter(o=>typeof isActiveOffer==='function'?isActiveOffer(o):true).length;
    const next=typeof clientNextVisit==='function'?clientNextVisit(c):null;
    const rank=typeof clientRankData==='function'?clientRankData(c):{score:Number(c[fields.score]||0)};
    const status=typeof clientStatusData==='function'?clientStatusData(c):{key:'active',label:'Actif'};
    const overdue=typeof plannedActions==='function'?plannedActions(c).some(a=>typeof actionIsPlanned==='function'&&actionIsPlanned(a)&&typeof actionDays==='function'&&actionDays(a)!==null&&actionDays(a)<0):false;
    let situation='active',label='Actif';
    if(balance>0.0005)situation='bad',label='Impayé';
    else if(status.key==='inactive')situation='inactive',label='Inactif';
    else if(overdue)situation='follow',label='À suivre';
    else if(norm(String(c[fields.clientType]||'')).includes('prospect'))situation='prospect',label='Prospect';
    return {ca,paid,balance,machines,visits,offers:offers.length,activeOffers,next,rank,status,situation,label};
  }
  function initials45(name){return String(name||'Client').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'CL';}
  function client45Rows(){
    let rows=[];
    if(typeof clientListRows==='function') rows=clientListRows().slice();
    else rows=CLIENTS.slice();
    const mode=window.__mgt45Quick||'';
    if(mode==='vip')rows=rows.filter(c=>client45Stats(c).rank.score>=78);
    if(mode==='follow')rows=rows.filter(c=>client45Stats(c).situation==='follow');
    if(mode==='bad')rows=rows.filter(c=>client45Stats(c).balance>0.0005);
    if(mode==='active')rows=rows.filter(c=>client45Stats(c).status.key!=='inactive');
    const sort=document.getElementById('mgt45Sort')?.value||'rank';
    // Pendant une recherche, le tri par défaut garde l'ordre de pertinence (nom trouvé d'abord).
    if(sort==='rank'&&norm((document.getElementById('clientListSearch')||{}).value||'').trim()) return rows;
    rows.sort((a,b)=>{const A=client45Stats(a),B=client45Stats(b);if(sort==='ca')return B.ca-A.ca;if(sort==='balance')return B.balance-A.balance;if(sort==='activity')return B.visits-A.visits;if(sort==='name')return String(a[fields.name]||'').localeCompare(String(b[fields.name]||''),'fr');return B.rank.score-A.rank.score||String(a[fields.name]||'').localeCompare(String(b[fields.name]||''),'fr');});
    return rows;
  }
  function ensure45UI(){
    const mod=document.getElementById('clientModule'); if(!mod||mod.dataset.mgt45Ready)return;
    mod.dataset.mgt45Ready='1';
    const head=mod.querySelector('.clientListHead');
    if(head){const sub=head.querySelector('.clientSub');if(sub)sub.textContent='Visualisez votre portefeuille, identifiez les priorités et ouvrez immédiatement la fiche client.';}
    const filters=mod.querySelector('.clientListFilters');
    const portfolio=document.createElement('div'); portfolio.className='mgt45Portfolio'; portfolio.innerHTML=`
      <div class="mgt45Kpis">
        <div class="mgt45Kpi"><label>Clients</label><strong id="mgt45Total">0</strong><small>Portefeuille visible</small></div>
        <div class="mgt45Kpi"><label>CA 2026</label><strong id="mgt45CA">0</strong><small>Facturé en 2026</small></div>
        <div class="mgt45Kpi"><label>Solde</label><strong id="mgt45Balance">0</strong><small>Reste à encaisser</small></div>
        <div class="mgt45Kpi"><label>À suivre</label><strong id="mgt45Follow">0</strong><small>Priorités commerciales</small></div>
        <div class="mgt45Kpi"><label>VIP</label><strong id="mgt45Vip">0</strong><small>Classement terrain ≥ 78</small></div>
      </div>
      <div class="mgt45Viewbar">
        <div class="mgt45Views">
          <button type="button" class="mgt45ViewBtn active" data-mgt45-view="cards">▦ Cartes</button>
          <button type="button" class="mgt45ViewBtn" data-mgt45-view="list">☷ Liste</button>
          <button type="button" class="mgt45ViewBtn" data-mgt45-view="360">◉ 360°</button>
        </div>
        <select id="mgt45Sort" class="mgt45Sort" aria-label="Trier les clients">
          <option value="rank">Trier : priorité MGT</option><option value="ca">CA 2026 décroissant</option><option value="balance">Solde décroissant</option><option value="activity">Activité / visites</option><option value="name">Nom A → Z</option>
        </select>
      </div>
      <div class="mgt45QuickFilters">
        <button type="button" class="mgt45Quick active" data-mgt45-quick="">Tous</button>
        <button type="button" class="mgt45Quick" data-mgt45-quick="active">Actifs</button>
        <button type="button" class="mgt45Quick" data-mgt45-quick="vip">VIP</button>
        <button type="button" class="mgt45Quick" data-mgt45-quick="follow">À suivre</button>
        <button type="button" class="mgt45Quick" data-mgt45-quick="bad">Impayés</button>
      </div>`;
    if(filters)mod.insertBefore(portfolio,filters); else mod.insertBefore(portfolio,mod.firstChild);
    const cards=document.createElement('div');cards.id='mgt45Cards';cards.className='mgt45Cards';mod.appendChild(cards);
    const list=mod.querySelector('.tableWrap');if(list){list.classList.add('mgt45ListWrap');list.id='mgt45ListWrap';}
    const wrap=document.createElement('div');wrap.className='mgt45_360';wrap.id='mgt45_360';wrap.hidden=true;wrap.innerHTML='<div class="mgt45_360Head"><strong>Fiche Client 360°</strong><select class="mgt45_360Select" id="mgt45_360Select"><option value="">Sélectionner un client</option></select></div><div class="mgt45_360Body" id="mgt45_360Body"><div class="empty">Sélectionnez un client pour afficher sa vue 360°.</div></div>';mod.appendChild(wrap);
    mod.querySelectorAll('[data-mgt45-view]').forEach(b=>b.addEventListener('click',()=>set45View(b.dataset.mgt45View)));
    mod.querySelectorAll('[data-mgt45-quick]').forEach(b=>b.addEventListener('click',()=>{window.__mgt45Quick=b.dataset.mgt45Quick||'';mod.querySelectorAll('[data-mgt45-quick]').forEach(x=>x.classList.toggle('active',x===b));render45();}));
    document.getElementById('mgt45Sort').addEventListener('change',render45);
    document.getElementById('mgt45_360Select').addEventListener('change',e=>render45360(e.target.value));
  }
  function set45View(view){window.__mgt45View=view;const mod=document.getElementById('clientModule');if(!mod)return;mod.setAttribute('data-mgt45-vue',view);mod.querySelectorAll('[data-mgt45-view]').forEach(b=>b.classList.toggle('active',b.dataset.mgt45View===view));const cards=document.getElementById('mgt45Cards'),list=document.getElementById('mgt45ListWrap'),v=document.getElementById('mgt45_360');if(cards)cards.hidden=view!=='cards';if(list)list.hidden=view!=='list';if(v)v.hidden=view!=='360';if(view==='360')populate45360();if(view==='cards')render45Cards();}
  // Les ~700 cartes ne sont dessinées que si l'écran Clients est affiché : au démarrage (sur
  // l'Accueil) ce travail coûtait près d'une seconde sur téléphone pour rien. Si l'écran est
  // encore masqué au moment du dessin (il s'affiche juste après), on dessine à l'image suivante.
  function render45Cards(){const box=document.getElementById('mgt45Cards');if(!box)return;const mod45=document.getElementById('clientModule');if(mod45&&!mod45.getClientRects().length){if(!box.__mgtImageSuivante){box.__mgtImageSuivante=true;requestAnimationFrame(function(){box.__mgtImageSuivante=false;if(mod45.getClientRects().length)render45Cards();});}return;}const rows=client45Rows();const carte45=c=>{const s=client45Stats(c),n=s.next;const status=s.situation==='inactive'?'inactive':s.situation;return `<article class="mgt45Card"><div class="mgt45StatusBar ${status}"></div><div class="mgt45CardBody"><div class="mgt45CardTop"><div class="mgt45Identity"><div class="mgt45Avatar">${esc(initials45(c[fields.name]))}</div><div><div class="mgt45Name">${esc(c[fields.name]||'Client sans nom')}</div><div class="mgt45Meta">${esc(shortLocation(c)||'Localisation non renseignée')}</div></div></div><div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end"><span class="mgt45Badge ${s.situation}">${esc(s.label)}</span>${s.rank.score>=78?'<span class="mgt45Badge vip">★ VIP</span>':''}</div></div><div class="mgt45Commercial"><div class="mgt45Metric"><label>CA 2026</label><strong>${esc(money45(s.ca))}</strong></div><div class="mgt45Metric"><label>Solde</label><strong>${esc(money45(s.balance))}</strong></div></div><div class="mgt45Activity"><div><strong>${s.machines}</strong><span>Machines</span></div><div><strong>${s.visits}</strong><span>Visites</span></div><div><strong>${s.activeOffers}</strong><span>Offres actives</span></div></div><div class="mgt45Next"><b>Priorité :</b> ${esc(n?(dateFr(actionMainDate(n))+' — '+(n.objective||n.type||'Action commerciale')):'Aucune action planifiée')}</div><div class="mgt45Actions"><button type="button" data-mgt45-open="${esc(c[fields.id])}">Ouvrir</button><button type="button" class="secondary" data-mgt45-edit="${esc(c[fields.id])}">Modifier</button></div></div></article>`;};
    const brancher45=root=>{root.querySelectorAll('[data-mgt45-open]').forEach(b=>b.onclick=e=>{e.stopPropagation();openClientById(b.dataset.mgt45Open);});root.querySelectorAll('[data-mgt45-edit]').forEach(b=>b.onclick=e=>{e.stopPropagation();const c=CLIENTS.find(x=>String(x[fields.id])===String(b.dataset.mgt45Edit));if(c)openClientDashboard(c,{edit:true});});};
    mgtRemplirProgressif(box,rows,carte45,brancher45,'<div class="empty" style="grid-column:1/-1">Aucun client ne correspond à cette sélection.</div>');
  }
  function update45Stats(){const rows=client45Rows();let ca=0,b=0,follow=0,vip=0;CLIENTS.forEach(c=>{const s=client45Stats(c);ca+=s.ca;b+=s.balance;if(s.situation==='follow')follow++;if(s.rank.score>=78)vip++;});document.getElementById('mgt45Total').textContent=rows.length;document.getElementById('mgt45CA').textContent=money45(ca);document.getElementById('mgt45Balance').textContent=money45(b);document.getElementById('mgt45Follow').textContent=follow;document.getElementById('mgt45Vip').textContent=vip;}
  function populate45360(){const sel=document.getElementById('mgt45_360Select');if(!sel)return;const current=sel.value;sel.innerHTML='<option value="">Sélectionner un client</option>'+CLIENTS.slice().sort((a,b)=>String(a[fields.name]||'').localeCompare(String(b[fields.name]||''),'fr')).map(c=>`<option value="${esc(c[fields.id])}">${esc(c[fields.name]||'Client')}</option>`).join('');if(current)sel.value=current;}
  function render45360(id){const body=document.getElementById('mgt45_360Body');if(!body)return;const c=CLIENTS.find(x=>String(x[fields.id])===String(id));if(!c){body.innerHTML='<div class="empty">Sélectionnez un client pour afficher sa vue 360°.</div>';return;}state.selected=c;state.edit=false;renderDetail(c);const detail=document.getElementById('detail');if(detail&&detail.parentElement!==body)body.appendChild(detail);}
  function render45(){ensure45UI();update45Stats();const view=window.__mgt45View||'cards';set45View(view);if(view==='list'&&typeof window.__mgt45OriginalRender==='function')window.__mgt45OriginalRender();}
  window.__mgt45View='cards';window.__mgt45Quick='';
  window.__mgt45OriginalRender=window.renderPagedClients;
  // set45View() redessine déjà les cartes quand elles sont affichées : les dessiner aussi
  // juste avant (comme auparavant) faisait tout le travail deux fois à chaque affichage.
  // Liste clients calculée seulement si l'écran Clients est affiché (sinon : au démarrage et après
  // chaque modification, tri et statistiques de 727 clients pour un écran caché). S'il s'affiche
  // juste après (ouverture de l'écran), elle est calculée à l'image suivante.
  window.renderPagedClients=function(){ensure45UI();const mod=document.getElementById('clientModule');if(mod&&!mod.getClientRects().length){if(!mod.__mgtImageSuivante){mod.__mgtImageSuivante=true;requestAnimationFrame(function(){mod.__mgtImageSuivante=false;if(mod.getClientRects().length)window.renderPagedClients();});}return;}if(typeof window.__mgt45OriginalRender==='function')window.__mgt45OriginalRender();update45Stats();set45View(window.__mgt45View||'cards');};
  const oldSetup=window.setup;
  window.setup=function(){oldSetup();ensure45UI();render45();};
})();
