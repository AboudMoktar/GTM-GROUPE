/* =====================================================================
   MGT CRM V4.7.1_A4 — erreurs visibles et rappel de sauvegarde
   - Journal des erreurs : erreurs non rattrapées, promesses rejetées, messages console.error / console.warn
     du CRM -> gardés sur cet appareil (50 derniers), visibles dans Paramètres (nombre, liste, copier, effacer).
   - Rappel « Sauvegarde complète » sur l'accueil quand la dernière date de plus de 7 jours (ou jamais) sur cet
     appareil, seulement pour les personnes qui ont le droit d'exporter (Paramètres > export).
   Aucune donnée client écrite, aucun appel réseau. Le journal et la date de sauvegarde restent sur l'appareil.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.1_A4', KJ='mgt_a4_journal', KS='mgt_a4_sauvegarde', MAX=50, JOURS=7;
function lire(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}}
function ecrire(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(429,e)}}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
/* ---------- journal des erreurs ---------- */
var J=lire(KJ,[]); if(!Array.isArray(J))J=[];
var dernier='',dernierT=0;
function texte(a){return [].map.call(a,function(x){if(x instanceof Error)return x.message||String(x);if(x&&typeof x==='object'){try{return JSON.stringify(x).slice(0,300);}catch(e){return String(x);}}return String(x);}).join(' ').replace(/\s+/g,' ').trim().slice(0,400);}
function noter(type,msg,ou){if(!msg)return;var t=Date.now();if(msg===dernier&&t-dernierT<2000)return;dernier=msg;dernierT=t;
  var mod='';try{mod=(typeof CURRENT_MODULE!=='undefined'&&CURRENT_MODULE)||'';if(mod&&typeof MODULES!=='undefined'&&MODULES[mod]&&MODULES[mod].label)mod=MODULES[mod].label;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(430,e)}
  J.push({t:new Date(t).toISOString(),type:type,msg:msg,ou:ou||'',mod:mod});if(J.length>MAX)J=J.slice(-MAX);ecrire(KJ,J);majParam();}
window.addEventListener('error',function(e){if(!e)return;var src=e.filename?String(e.filename).split('/').pop()+(e.lineno?':'+e.lineno:''):'';noter('erreur',(e.message||'Erreur')+'',src);});
window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;noter('erreur',r&&r.message?r.message:texte([r]),'promesse');});
['error','warn'].forEach(function(k){var o=console[k];if(typeof o!=='function'||o.__a4)return;var f=function(){try{noter(k==='error'?'erreur':'avertissement',texte(arguments),'console');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(431,e)}return o.apply(console,arguments);};f.__a4=true;console[k]=f;});
function recents(){var lim=Date.now()-JOURS*864e5;return J.filter(function(x){return Date.parse(x.t)>=lim;});}
function fr(iso){try{return new Date(iso).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(e){return iso;}}
function majParam(){var host=document.getElementById('mgtA4Err');if(!host)return;var n=recents().length,b=host.querySelector('.mgtA4N'),s=host.querySelector('.mgtA4Txt small');
  if(b){b.textContent=n;b.classList.toggle('on',n>0);}if(s)s.textContent=n?(n>1?n+' erreurs ou avertissements':'1 erreur ou avertissement')+' ces 7 derniers jours sur cet appareil':'Aucune erreur ces 7 derniers jours sur cet appareil';}
function poserParam(){var m=document.getElementById('settingsModule');if(!m||document.getElementById('mgtA4Err'))return;
  var sec=document.createElement('div');sec.className='settingsSection';sec.id='mgtA4Err';
  sec.innerHTML='<div class="settingsSectionHead"><strong>Journal des erreurs</strong><span>Les problèmes rencontrés par le CRM sur cet appareil, pour les signaler</span></div><div class="mgtA4Line"><span class="mgtA4N" aria-live="polite">0</span><span class="mgtA4Txt"><b>Erreurs récentes</b><small></small></span><button type="button" class="secondary" data-a4="voir">Voir le journal</button></div>';
  var heads=m.querySelectorAll('.settingsSection');var ap=heads.length?heads[heads.length-1]:null;if(ap&&ap.parentNode)ap.parentNode.insertBefore(sec,ap.nextSibling);else m.appendChild(sec);
  sec.addEventListener('click',function(e){if(e.target.closest('[data-a4="voir"]'))ouvrir();});majParam();}
function ouvrir(){var d=document.getElementById('mgtA4Dlg');if(!d){d=document.createElement('div');d.id='mgtA4Dlg';d.hidden=true;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','Journal des erreurs');document.body.appendChild(d);
    d.addEventListener('click',async function(e){var a=e.target.closest('[data-a4]');if(e.target===d||(a&&a.getAttribute('data-a4')==='fermer')){d.hidden=true;return;}if(!a)return;var k=a.getAttribute('data-a4');
      if(k==='copier'){var t=J.slice().reverse().map(function(x){return fr(x.t)+' | '+x.type+' | '+(x.mod||'-')+' | '+x.msg+(x.ou?' ('+x.ou+')':'');}).join('\n');var ok=function(){a.textContent='Copié';setTimeout(function(){a.textContent='Copier';},1500);};try{navigator.clipboard.writeText('Journal des erreurs CRM MGT ('+((window.MGT_V469||{}).version||'')+')\n'+t).then(ok,function(){});}catch(x){globalThis.__mgtC&&globalThis.__mgtC(432,x)}}
      if(k==='effacer'){if(await MGT_DLG.confirmer('Effacer le journal des erreurs de cet appareil ?')){J=[];ecrire(KJ,J);remplir();majParam();}}});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!d.hidden){e.preventDefault();d.hidden=true;}},true);}
  remplir();d.hidden=false;var f=d.querySelector('[data-a4="fermer"]');if(f)try{f.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(433,e)}}
function remplir(){var d=document.getElementById('mgtA4Dlg');if(!d)return;var L=J.slice().reverse();
  d.innerHTML='<div class="mgtA4Box"><div class="mgtA4Head"><span>Journal des erreurs ('+L.length+')</span><button type="button" class="secondary" data-a4="fermer" data-mgt-btn="compact" aria-label="Fermer">✕</button></div><div class="mgtA4List">'+(L.length?L.map(function(x){return '<div class="mgtA4Item"><div class="mgtA4Meta">'+esc(fr(x.t))+' · '+(x.type==='erreur'?'Erreur':'Avertissement')+(x.mod?' · module '+esc(x.mod):'')+(x.ou?' · '+esc(x.ou):'')+'</div><code>'+esc(x.msg)+'</code></div>';}).join(''):'<p>Aucune erreur enregistrée sur cet appareil.</p>')+'</div><div class="mgtA4Foot"><button type="button" class="secondary" data-a4="copier"'+(L.length?'':' disabled')+'>Copier</button><button type="button" class="secondary" data-a4="effacer"'+(L.length?'':' disabled')+'>Effacer</button></div></div>';}
/* ---------- rappel de sauvegarde ---------- */
function noterSauvegarde(){ecrire(KS,new Date().toISOString());poserRappel();}
function brancher(){var f=window.downloadBlob;if(typeof f!=='function'||f.__a4)return;var g=function(content,name){try{if(/^(backup_complet_MGT_|sauvegarde_base_clients_MGT_)/.test(String(name||'')))noterSauvegarde();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(434,e)}return f.apply(this,arguments);};g.__a4=true;window.downloadBlob=g;}
function peut(){try{if(typeof window.CRM_CAN==='function')return !!window.CRM_CAN('settings','export');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(435,e)}return true;}
function jours(){var d=lire(KS,null);if(!d)return null;return Math.floor((Date.now()-Date.parse(d))/864e5);}
var SAVE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3"/><rect x="8" y="13" width="8" height="6" rx="1"/></svg>';
function poserRappel(){var hub=document.getElementById('mgtHub');if(!hub)return;[].forEach.call(hub.querySelectorAll('.mgtA4Bk'),function(e){e.remove();});
  var j=jours();if(!peut()||(j!==null&&j<JOURS))return;var txt=j===null?'Jamais faite sur cet appareil':'Dernière : il y a '+j+' jour'+(j>1?'s':'');
  var box=[].filter.call(hub.querySelectorAll('.hubBox'),function(b){var h=b.querySelector('h3');return h&&/Aujourd/.test(h.textContent);})[0];
  if(box){var r=document.createElement('button');r.type='button';r.className='hubRow mgtA4Bk';r.setAttribute('data-mgt-btn','carte');r.setAttribute('data-a4-bk','1');r.innerHTML='<span class="hubRowIc">'+SAVE+'</span><span class="hubRowTx"><b>Sauvegarde complète</b><small>'+txt+'</small></span><span class="hubRowN">!</span>';box.appendChild(r);}
  var sec=[].filter.call(hub.querySelectorAll('.hubSec'),function(s){return /Aujourd/.test(s.textContent);})[0],path=sec&&sec.nextElementSibling;
  if(path&&path.classList.contains('hubPath')){var s2=document.createElement('button');s2.type='button';s2.className='hubStep2 mgtA4Bk';s2.setAttribute('data-mgt-btn','carte');s2.setAttribute('data-a4-bk','1');s2.innerHTML='<span class="hubDot">'+SAVE+'</span><span class="hubStepTx"><b>Sauvegarde complète</b><small>'+txt+'</small></span><span class="hubBd">!</span><span class="hubChev" aria-hidden="true">›</span>';path.appendChild(s2);}}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-a4-bk]');if(!b)return;e.preventDefault();e.stopPropagation();try{if(typeof window.exportFullBackup==='function')window.exportFullBackup();}catch(x){noter('erreur',x.message||String(x),'sauvegarde');}},true);
var prevu=false;function tout(){if(prevu)return;prevu=true;requestAnimationFrame(function(){prevu=false;brancher();poserParam();var hub=document.getElementById('mgtHub');if(hub&&!hub.querySelector('.mgtA4Bk')&&hub.offsetParent)poserRappel();});}
function demarrer(){brancher();poserParam();poserRappel();new MutationObserver(tout).observe(document.body,{childList:true,subtree:true});document.addEventListener('mgt-crm-user-ready',function(){setTimeout(poserRappel,0);});}
if(document.body)demarrer();else document.addEventListener('DOMContentLoaded',demarrer);
window.MGT_A4={version:VERSION,journal:function(){return J.slice();},noter:noter,ouvrir:ouvrir,joursDepuisSauvegarde:jours,rappel:poserRappel};
})();
