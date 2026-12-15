(function(){
  'use strict';
  if(window.__mgtV453Phase6Lot1CalMobile) return;
  window.__mgtV453Phase6Lot1CalMobile = true;

  var MOBILE_MAX = 480;
  var built = false, optsOpen = false, searchOpen = false;

  function mod(){ return document.getElementById('calendarModule'); }
  function controls(){ var m=mod(); return m ? m.querySelector('.calendarControls') : null; }
  function isMobile(){ return window.innerWidth <= MOBILE_MAX; }

  function syncSelect(v){ var s=document.getElementById('calendarMode'); if(s){ try{ s.value=v; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(72,e)} } }

  function updateActive(){
    var m=mod(); if(!m) return;
    var cur=null;
    var s=document.getElementById('calendarMode'); if(s && s.value) cur=s.value;
    if(!cur){ try{ cur=String(pilotCalendarMode||''); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(73,e)} }
    var btns=m.querySelectorAll('.lot1Views button');
    for(var i=0;i<btns.length;i++){ btns[i].classList.toggle('lot1Active', btns[i].getAttribute('data-mode')===cur); }
  }

  function setMode(v){
    try{ pilotCalendarMode=v; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(74,e)}
    syncSelect(v);
    try{ renderCalendar(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(75,e)}
    updateActive();
  }

  function mkButton(id, cls, label, title){
    var b=document.createElement('button');
    b.type='button';
    if(id) b.id=id;
    if(cls) b.className=cls;
    b.textContent=label;
    if(title){ b.title=title; b.setAttribute('aria-label',title); }
    return b;
  }

  // Reprise des commandes existantes CalendrierPreview (Apercu / Imprimer / Export PDF).
  // NB : dans la base, phase6SetupToolbar() recree ces boutons APRES CalendrierPreview.init(),
  // ce qui perd leurs raccordements (onclick=null, constate PC et mobile). On les reconnecte
  // ici aux MEMES methodes existantes (aucune fonctionnalite nouvelle), et on restaure a l'identique.
  var lot1Wired=false;
  function wirePreview(){
    if(typeof CalendrierPreview==='undefined') return;
    var p=document.getElementById('calPreviewBtn'), pr=document.getElementById('calPrintBtn'), pd=document.getElementById('calPdfBtn');
    if(p && !p.onclick){ p.onclick=function(){ CalendrierPreview.open(); }; }
    if(pr && !pr.onclick){ pr.onclick=function(){ CalendrierPreview.open(); setTimeout(function(){ CalendrierPreview.print(); },200); }; }
    if(pd && !pd.onclick){ pd.onclick=function(){ CalendrierPreview.open(); setTimeout(function(){ CalendrierPreview.exportPdf(); },200); }; }
    lot1Wired=true;
  }
  function unwirePreview(){
    if(!lot1Wired) return;
    ['calPreviewBtn','calPrintBtn','calPdfBtn'].forEach(function(id){ var n=document.getElementById(id); if(n) n.onclick=null; });
    lot1Wired=false;
  }

  function build(){
    var m=mod(); if(!m) return;
    if(!window.__mgtV453Lot1SetupRan) return;
    if(!isMobile()){ teardown(); return; }
    if(built) return;
    var c=controls(); if(!c) return;
    m.classList.add('lot1-cal-mobile');

    var bar=document.createElement('div'); bar.className='lot1CalBar';

    var views=document.createElement('div'); views.className='lot1Views';
    [['day','Jour'],['week','Semaine'],['month','Mois']].forEach(function(d){
      var b=mkButton('', 'lot1ViewBtn', d[1], 'Vue '+d[1]);
      b.setAttribute('data-mode', d[0]);
      b.addEventListener('click', function(){ setMode(d[0]); });
      views.appendChild(b);
    });
    var yb=mkButton('', 'lot1ViewBtn', 'Année', 'Vue annuelle');
    yb.setAttribute('data-mode','year');
    yb.addEventListener('click', function(){ try{ openAnnualCalendar(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(76,e)} updateActive(); });
    views.appendChild(yb);
    bar.appendChild(views);

    var icons=document.createElement('div'); icons.className='lot1Icons';

    var prev=document.getElementById('calPrev');
    var today=document.getElementById('calToday');
    var next=document.getElementById('calNext');
    var add=document.getElementById('phase6AddAction');
    var searchLabel=c.querySelector('.phase6Search');
    var preview=document.getElementById('calPreviewBtn');
    var printB=document.getElementById('calPrintBtn');
    var pdfB=document.getElementById('calPdfBtn');

    if(prev) icons.appendChild(prev);
    if(today) icons.appendChild(today);
    if(next) icons.appendChild(next);

    var bell=mkButton('lot1CalReminders','lot1IconBtn','🔔','Tâches & rappels');
    bell.addEventListener('click', function(){ try{ openModule('tasks'); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(77,e)} });
    icons.appendChild(bell);

    var sBtn=mkButton('lot1CalSearch','lot1IconBtn','🔍','Rechercher une action');
    sBtn.addEventListener('click', function(){
      searchOpen=!searchOpen;
      bar.classList.toggle('lot1SearchOpen', searchOpen);
      sBtn.classList.toggle('lot1Active', searchOpen);
      if(searchOpen){ var i=document.getElementById('calendarQuickSearch'); if(i){ setTimeout(function(){ try{ i.focus(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(78,e)} },40); } }
    });
    icons.appendChild(sBtn);

    var optBtn=mkButton('lot1CalOptionsBtn','lot1IconBtn lot1OptionsBtn','☰','Options du calendrier');
    optBtn.addEventListener('click', function(e){
      e.stopPropagation();
      optsOpen=!optsOpen;
      if(opts) opts.classList.toggle('lot1Open', optsOpen);
      optBtn.classList.toggle('lot1Active', optsOpen);
    });
    icons.appendChild(optBtn);

    if(add) icons.appendChild(add);
    bar.appendChild(icons);

    var searchRow=document.createElement('div'); searchRow.className='lot1SearchRow';
    if(searchLabel) searchRow.appendChild(searchLabel);
    bar.appendChild(searchRow);

    var opts=document.createElement('div'); opts.className='lot1Options';
    [preview,printB,pdfB].forEach(function(n){ if(n){ n.classList.remove('phase6Print'); opts.appendChild(n); } });
    bar.appendChild(opts);

    var top=m.querySelector('.calendarTop');
    if(!top) return;
    top.appendChild(bar);

    document.addEventListener('click', onDocClick, true);
    document.addEventListener('keydown', onKey, true);

    wirePreview();
    built=true;
    updateActive();
  }

  function onDocClick(e){
    if(!optsOpen) return;
    var m=mod(); if(!m) return;
    var o=m.querySelector('.lot1Options'), b=document.getElementById('lot1CalOptionsBtn');
    if(o && !o.contains(e.target) && (!b || (!b.contains(e.target) && e.target!==b))){
      optsOpen=false; o.classList.remove('lot1Open'); if(b) b.classList.remove('lot1Active');
    }
  }
  function onKey(e){
    if(e.key==='Escape' && optsOpen){
      optsOpen=false;
      var m=mod(); if(m){ var o=m.querySelector('.lot1Options'); if(o) o.classList.remove('lot1Open'); }
      var b=document.getElementById('lot1CalOptionsBtn'); if(b) b.classList.remove('lot1Active');
    }
  }
  function onResize(){ try{ decorate(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(79,e)} }

  function teardown(){
    var m=mod(); if(!m){ built=false; return; }
    var c=controls();
    var bar=m.querySelector('.lot1CalBar');
    if(bar){
      if(c){
        var moved=[].slice.call(bar.querySelectorAll('#calPrev,#calToday,#calNext,.phase6Search,#phase6AddAction,#calPreviewBtn,#calPrintBtn,#calPdfBtn'));
        moved.forEach(function(node){
          var id=node.id, already;
          if(id){ already=c.querySelector('#'+id); } else { already=c.querySelector('.phase6Search'); }
          if(!already || already===node){ c.appendChild(node); }
        });
        var seq=[document.getElementById('calPrev'),document.getElementById('calToday'),document.getElementById('calNext'),
                 document.getElementById('calendarMode'),c.querySelector('.phase6Search'),
                 document.getElementById('phase6AddAction'),document.getElementById('annualCalendarBtn'),
                 document.getElementById('calPreviewBtn'),document.getElementById('calPrintBtn'),document.getElementById('calPdfBtn')];
        seq.forEach(function(n){ if(n) c.appendChild(n); });
        ['calPrintBtn','calPdfBtn'].forEach(function(id){ var n=document.getElementById(id); if(n) n.classList.add('phase6Print'); });
      }
      if(bar.parentNode) bar.parentNode.removeChild(bar);
    }
    m.classList.remove('lot1-cal-mobile');
    document.removeEventListener('click', onDocClick, true);
    document.removeEventListener('keydown', onKey, true);
    unwirePreview();
    built=false; optsOpen=false; searchOpen=false;
  }

  function decorate(){
    var m=mod(); if(!m) return;
    if(isMobile()){ m.classList.add('lot1-cal-mobile'); if(!built) build(); }
    else { if(built) teardown(); else { var mm=mod(); if(mm) mm.classList.remove('lot1-cal-mobile'); } }
  }

  // setup() n'est appele qu'une seule fois (apres initApp). On s'y accroche pour construire
  // apres le dernier phase6SetupToolbar() (qui reconstruit .calendarControls).
  try{
    if(typeof setup==='function'){
      var _setup=setup;
      setup=function(){ var r=_setup.apply(this,arguments); window.__mgtV453Lot1SetupRan=true; try{ decorate(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(80,e)} return r; };
    }
  }catch(e){}

  // Tient l'etat « vue active » a jour a chaque rendu (changements declenches par la data aussi).
  try{
    if(typeof renderCalendar==='function'){
      var _rc=renderCalendar;
      renderCalendar=function(){ var r=_rc.apply(this,arguments); try{ updateActive(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(82,e)} return r; };
    }
  }catch(e){}

  function kick(){ try{ decorate(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(84,e)} }
  window.addEventListener('resize', function(){ try{ onResize(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(85,e)} });
  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded', function(){ setTimeout(kick,60); }); }
  else { setTimeout(kick,60); }
  setTimeout(function(){ if(window.__mgtV453Lot1SetupRan) kick(); }, 500);
  setTimeout(function(){ if(window.__mgtV453Lot1SetupRan) kick(); }, 1400);
  setTimeout(function(){ if(window.__mgtV453Lot1SetupRan) kick(); }, 2600);
})();
