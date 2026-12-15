/* Pièces jointes des tâches (reprises du CRM de l'associé, V4.6.7.T1b, adaptées à GTM) :
   fichiers rangés dans « fichiers » de GTM Groupe (comme les PDF d'offres), téléchargés seulement à l'ouverture.
   Tâche interne : t.files ; tâche client : fiche client, champ TaskFiles (eventId -> liste).
   Référence : {id, name, type, size, fid, by, added}. Photos réduites avant l'envoi. 6 Mo maximum par fichier. */
(function(){'use strict';
var MAX=6*1048576;
var EXT={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',txt:'text/plain',csv:'text/csv'};
function hote(){try{var h=window.parent;return(h&&h!==window&&typeof h.fichierSauver==='function'&&typeof h.fichierCharger==='function')?h:null;}catch(e){return null;}}
function ext(n){var m=/\.([a-z0-9]+)$/i.exec(String(n||''));return m?m[1].toLowerCase():'';}
function mimeOf(f){var e=ext(f.name);if(EXT[e])return EXT[e];return /^image\/(jpeg|png|webp)$/.test(f.type)?f.type:'';}
function say(m){try{toast(m);}catch(e){}}
function uid(){try{return crypto.randomUUID().replace(/-/g,'');}catch(e){return Date.now().toString(36)+Math.random().toString(36).slice(2,10);}}
function mo(n){return n>=1048576?(n/1048576).toFixed(1).replace('.',',')+' Mo':Math.max(1,Math.round(n/1024))+' Ko';}
function who(){try{return String(syncUser()||'').split('@')[0];}catch(e){return '';}}
function icon(t){t=String(t||'');return /^image/.test(t)?'🖼️':/pdf/.test(t)?'📕':/word/.test(t)?'📝':/sheet|excel|csv/.test(t)?'📊':/presentation|powerpoint/.test(t)?'📽️':'📄';}
function can(act){try{if(typeof window.CRM_CAN==='function'&&!window.CRM_CAN('communication',act)){say('Droit insuffisant.');return false;}}catch(e){}return true;}
function enLigne(){try{return navigator.onLine!==false;}catch(e){return true;}}
function lireFichier(f){return new Promise(function(res,rej){var r=new FileReader();r.onerror=function(){rej(new Error('lecture impossible'));};r.onload=function(){res(String(r.result||''));};r.readAsDataURL(f);});}
/* Photo : réduite à 1600 px, JPEG ; gardée telle quelle si la réduction ne gagne rien. */
function compress(f){return new Promise(function(res){var img=new Image(),u=URL.createObjectURL(f);img.onload=function(){var r=Math.min(1,1600/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*r);c.height=Math.round(img.height*r);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(function(b){if(!b||(r===1&&f.type==='image/jpeg'&&b.size>=f.size)){res(f);return;}res(new File([b],f.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}));},'image/jpeg',.75);};img.onerror=function(){URL.revokeObjectURL(u);res(f);};img.src=u;});}
function avecDelai(p,ms){return Promise.race([Promise.resolve(p).then(function(){return true;},function(){return false;}),new Promise(function(r){setTimeout(function(){r(false);},ms);})]);}
function ctxOf(a){if(a._from==='internal')return{k:'int',id:a._int.id,label:'Tâche interne'};var eid=String(a.eventId);if(eid.indexOf('auto-')===0||eid.indexOf('manual-')===0)return null;return{k:'cli',cid:String(a.client[fields.id]),eid:eid,label:String(a.client[fields.name]||'')};}
function clientOf(x){return (typeof CLIENTS!=='undefined'?CLIENTS:[]).filter(function(c){return String(c[fields.id])===x.cid;})[0];}
function getRefs(x){if(x.k==='int'){var t=window.__tkInt&&window.__tkInt.get(x.id);return t&&Array.isArray(t.files)?t.files.slice():[];}var c=clientOf(x),m=c&&c.TaskFiles;return m&&Array.isArray(m[x.eid])?m[x.eid].slice():[];}
async function setRefs(x,refs){if(x.k==='int'){if(!(await window.__tkInt.setFiles(x.id,refs)))throw new Error('tâche introuvable ou enregistrement refusé');return;}
  var c=clientOf(x);if(!c)throw new Error('fiche introuvable');var m=Object.assign({},c.TaskFiles||{});if(refs.length)m[x.eid]=refs;else delete m[x.eid];
  var ok=await dm.updateClient(String(c[fields.id]),{TaskFiles:m});if(!ok)throw new Error('enregistrement refusé');await rebuildClientCache();}
function count(a){try{var x=ctxOf(a);return x?getRefs(x).length:0;}catch(e){return 0;}}
function versBlob(d){var i=d.indexOf(','),meta=d.slice(5,i),b64=/;base64/.test(meta),type=meta.replace(/;base64/,'')||'application/octet-stream',s=b64?atob(d.slice(i+1)):decodeURIComponent(d.slice(i+1)),u=new Uint8Array(s.length);for(var k=0;k<s.length;k++)u[k]=s.charCodeAt(k);return new Blob([u],{type:type});}
async function openFile(ref){var h=hote();if(!h){say('Pièces jointes disponibles dans GTM Groupe seulement.');return;}
  if(!ref.fid){say('Ce fichier est encore chez l’associé : il sera récupéré à la prochaine synchronisation.');return;}
  try{say('Ouverture…');var d=await h.fichierCharger(ref.fid);if(!d||String(d).indexOf('data:')!==0){say(enLigne()?'Fichier introuvable.':'Connexion requise pour ouvrir ce fichier.');return;}
    var url=URL.createObjectURL(versBlob(String(d)));
    if(/^image\//.test(ref.type)){var v=document.createElement('div');v.id='tkImgViewer';v.innerHTML='<img alt="">';v.firstChild.src=url;v.onclick=function(){v.remove();URL.revokeObjectURL(url);};document.body.appendChild(v);}
    else{var a=document.createElement('a');a.href=url;a.download=ref.name||'fichier';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(url);a.remove();},60000);}}
  catch(e){try{console.warn('PJ :',e);}catch(x){globalThis.__mgtC&&globalThis.__mgtC(57,x)}say('Impossible d’ouvrir ce fichier (connexion ou droits).');}}
function openSheet(a){var x=ctxOf(a);if(!x){say('Tâche automatique non enregistrée : changez son état ou modifiez-la d’abord pour pouvoir joindre un fichier.');return;}
  var old=document.getElementById('tkFilesSheet');if(old)old.remove();var busy=false,m=document.createElement('div');m.id='tkFilesSheet';
  m.innerHTML='<div class="tfBox" role="dialog" aria-modal="true" aria-label="Pièces jointes"><div class="tfHead"><strong>Pièces jointes</strong><button type="button" data-x="1">Fermer</button></div><div class="tfSub" id="tfInfo"></div><div class="tfList" id="tfList"></div>'
  +'<div class="tfBtns"><button type="button" id="tfPick" class="ok">📎 Joindre un fichier ou une photo</button><button type="button" id="tfCam">📷 Prendre une photo</button></div><div class="tfMsg" id="tfMsg" role="status"></div>'
  +'<input type="file" id="tfFile" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv" hidden><input type="file" id="tfCamIn" accept="image/*" capture="environment" hidden></div>';
  document.body.appendChild(m);
  var list=m.querySelector('#tfList'),msg=m.querySelector('#tfMsg'),info=m.querySelector('#tfInfo');
  function say2(t){msg.textContent=t;}
  function paint(){var refs=getRefs(x);info.textContent=(x.label||'')+' · '+(refs.length?refs.length+' pièce(s) jointe(s)':'Aucune pièce jointe')+' · 6 Mo maximum par fichier ; les photos sont réduites.';
    list.innerHTML=refs.map(function(r,i){return'<div class="tfRow"><span class="tfIco">'+icon(r.type)+'</span><div class="tfName"><b>'+esc(r.name||'fichier')+'</b><div class="tfMeta">'+mo(r.size||0)+(r.by?' · '+esc(r.by):'')+(r.fid?'':' · en attente de récupération')+'</div></div><button type="button" data-open="'+i+'">Ouvrir</button><button type="button" data-del="'+i+'" title="Retirer" aria-label="Retirer">🗑</button></div>';}).join('');}
  paint();
  async function add(files){if(busy||!files.length)return;if(!can('edit'))return;var h=hote();
    if(!h){say2('Pièces jointes disponibles dans GTM Groupe seulement.');return;}
    if(!enLigne()){say2('Connexion requise pour joindre un fichier.');return;}
    busy=true;var refs=getRefs(x),up=[],n=0,refus=[];
    try{for(var i=0;i<files.length;i++){var f=files[i],mime=mimeOf(f);n++;if(!mime){refus.push(f.name+' (type non accepté)');continue;}
        say2('Envoi '+n+' / '+files.length+' : '+f.name+'…');var g=/^image\//.test(mime)?await compress(f):f;if(g.size>MAX){refus.push(f.name+' (plus de 6 Mo)');continue;}
        var m2=mimeOf(g)||mime,d=await lireFichier(g);if(d.indexOf('data:')!==0){refus.push(f.name+' (lecture impossible)');continue;}
        d='data:'+m2+d.slice(d.indexOf(';'));
        var fid='tpj_'+uid();if(!(await avecDelai(h.fichierSauver(fid,d),60000))){refus.push(f.name+' (échec de l’envoi)');continue;}
        up.push(fid);refs.push({id:uid(),name:g.name,type:m2,size:g.size,fid:fid,by:who(),added:new Date().toISOString()});}
      if(up.length){try{await setRefs(x,refs);say2(up.length+' fichier(s) joint(s).'+(refus.length?' Refusé(s) : '+refus.join(', ')+'.':''));}
        catch(err){up.forEach(function(fid){try{h.fichierEffacer&&h.fichierEffacer(fid);}catch(e3){}});say2('Enregistrement impossible : '+((err&&err.message)||err));}}}
    finally{busy=false;if(!up.length&&refus.length)say2('Aucun fichier joint. Refusé(s) : '+refus.join(', ')+'.');paint();try{renderTaskReminders();}catch(e){}}}
  m.querySelector('#tfPick').onclick=function(){m.querySelector('#tfFile').click();};
  m.querySelector('#tfCam').onclick=function(){m.querySelector('#tfCamIn').click();};
  ['tfFile','tfCamIn'].forEach(function(id){m.querySelector('#'+id).onchange=function(e){var fs=Array.prototype.slice.call(e.target.files||[]);e.target.value='';add(fs);};});
  m.onclick=async function(e){var t=e.target;if(t===m||t.closest('[data-x]')){if(!busy)m.remove();return;}
    var o=t.closest('[data-open]'),dl=t.closest('[data-del]');var refs=getRefs(x);
    if(o){var r=refs[+o.dataset.open];if(r)openFile(r);}
    else if(dl){var r2=refs[+dl.dataset.del];if(!r2||busy)return;if(!can('edit'))return;if(!confirm('Retirer cette pièce jointe ?\n'+(r2.name||'')))return;busy=true;
      try{await setRefs(x,refs.filter(function(y){return y.id!==r2.id;}));try{var h2=hote();if(h2&&h2.fichierEffacer&&r2.fid)h2.fichierEffacer(r2.fid);}catch(e4){}say2('Pièce jointe retirée.');}
      catch(err){say2('Impossible de retirer : '+((err&&err.message)||err));}finally{busy=false;paint();try{renderTaskReminders();}catch(e5){}}}};}
window.__tkFiles={count:count,open:openSheet};
})();
