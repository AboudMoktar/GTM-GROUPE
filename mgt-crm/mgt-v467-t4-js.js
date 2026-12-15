(function(){'use strict';
var BUILTIN=[
{id:'B-offre',name:'Offre client',type:'offre',items:['Établir le devis','Vérifier les prix et les conditions','Générer le PDF','Envoyer au client','Relancer dans 7 jours']},
{id:'B-rapport',name:'Rapport',type:'rapport',items:['Collecter les chiffres','Rédiger le rapport','Relecture','Envoyer']},
{id:'B-mailing',name:'Mailing',type:'mailing',items:['Choisir la cible','Rédiger le message','Faire valider','Envoyer','Suivre les réponses']},
{id:'B-presentation',name:'Présentation',type:'presentation',items:['Définir le plan','Préparer les diapositives','Relecture','Envoyer ou présenter']}];
function say(m){try{toast(m);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(62,e)}}
function uid(){return 'S'+Date.now().toString(36)+__mgtAlea().toString(36).slice(2,6);}
function can(act){try{if(typeof window.CRM_CAN==='function'&&!window.CRM_CAN('communication',act)){say('Droit insuffisant.');return false;}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(63,e)}return true;}
function ctxOf(a){if(a._from==='internal')return{k:'int',id:a._int.id,label:'Tâche interne',type:a.type||'autre',status:a.status};var eid=String(a.eventId);if(eid.indexOf('auto-')===0||eid.indexOf('manual-')===0)return null;return{k:'cli',cid:String(a.client[fields.id]),eid:eid,label:String(a.client[fields.name]||''),type:a.type||'autre',status:a.status};}
function clientOf(x){return (typeof CLIENTS!=='undefined'?CLIENTS:[]).filter(function(c){return String(c[fields.id])===x.cid;})[0];}
function getSubs(x){if(x.k==='int')return window.__tkInt.getSubs(x.id);var c=clientOf(x),m=c&&c.TaskSubs;return m&&Array.isArray(m[x.eid])?m[x.eid].slice():[];}
async function setSubs(x,subs){if(x.k==='int'){if(!(await window.__tkInt.setSubs(x.id,subs)))throw new Error('tâche introuvable ou enregistrement refusé');return;}var c=clientOf(x);if(!c)throw new Error('fiche introuvable');var m=Object.assign({},c.TaskSubs||{});if(subs.length)m[x.eid]=subs;else delete m[x.eid];var ok=await dm.updateClient(String(c[fields.id]),{TaskSubs:m});if(!ok)throw new Error('enregistrement refusé');await rebuildClientCache();}
function label(a){try{var x=ctxOf(a);if(!x)return '☑';var s=getSubs(x);if(!s.length)return '☑';var d=s.filter(function(i){return i.done;}).length;return '☑ '+d+'/'+s.length;}catch(e){return '☑';}}
function allTemplates(){var c=[];try{c=window.__tkInt.templates();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(64,e)}return BUILTIN.map(function(b){return Object.assign({custom:false},b);}).concat(c);}
function pickTemplate(cb){var old=document.getElementById('tkTplPick');if(old)old.remove();var m=document.createElement('div');m.id='tkTplPick';var T=allTemplates();
m.innerHTML='<div class="tsBox"><div class="tsHead"><strong>Choisir un modèle</strong><button type="button" data-x="1">Fermer</button></div>'+T.map(function(t,i){return'<div class="tsTpl"><button type="button" class="tsPick" data-i="'+i+'"><b>'+esc(t.name)+'</b><span>'+t.items.length+' étape(s)'+(t.custom?' · modèle de l’équipe':'')+'</span></button>'+(t.custom?'<button type="button" data-del="'+i+'" title="Supprimer ce modèle">🗑</button>':'')+'</div>';}).join('')+'</div>';
document.body.appendChild(m);m.onclick=function(e){var t=e.target;if(t===m||t.closest('[data-x]')){m.remove();return;}var d=t.closest('[data-del]');if(d){var tp=T[+d.dataset.del];if(tp&&confirm('Supprimer le modèle « '+tp.name+' » pour toute l’équipe ?')){window.__tkInt.deleteTemplate(tp.id).then(function(ok){if(ok){m.remove();pickTemplate(cb);}});}return;}var p=t.closest('[data-i]');if(p){var tp2=T[+p.dataset.i];m.remove();if(tp2)cb(tp2);}};}
function openSubs(a){var x=ctxOf(a);if(!x){say('Tâche automatique non enregistrée : changez son état ou modifiez-la d’abord pour ajouter des sous-tâches.');return;}
var old=document.getElementById('tkSubSheet');if(old)old.remove();var m=document.createElement('div');m.id='tkSubSheet';
m.innerHTML='<div class="tsBox"><div class="tsHead"><strong>Sous-tâches</strong><button type="button" data-x="1">Fermer</button></div><div class="tsSub" id="tsInfo"></div><div class="tsBar"><i id="tsFill"></i></div><div id="tsList"></div>'
+'<div class="tsAdd"><textarea id="tsNew" rows="2" placeholder="Nouvelle étape (une par ligne pour en ajouter plusieurs)" maxlength="1500"></textarea><button type="button" id="tsAdd" class="ok">Ajouter</button></div>'
+'<div class="tsBtns"><button type="button" id="tsTpl">📋 Appliquer un modèle</button><button type="button" id="tsSave">💾 Enregistrer comme modèle</button></div><div id="tsDone"></div></div>';
document.body.appendChild(m);var list=m.querySelector('#tsList'),info=m.querySelector('#tsInfo'),fill=m.querySelector('#tsFill'),doneBox=m.querySelector('#tsDone');var busy=false;
function paint(){var s=getSubs(x),d=s.filter(function(i){return i.done;}).length;info.textContent=(x.label||'')+' · '+(s.length?d+' / '+s.length+' faite(s)':'Aucune sous-tâche');fill.style.width=s.length?Math.round(d*100/s.length)+'%':'0%';
list.innerHTML=s.map(function(i,n){return'<div class="tsRow'+(i.done?' done':'')+'"><button type="button" class="tsChk" data-t="'+n+'" aria-label="Cocher">'+(i.done?'☑':'☐')+'</button><span class="tsTxt" data-e="'+n+'" title="Toucher pour modifier">'+esc(i.t)+'</span><button type="button" class="tsMv" data-u="'+n+'" title="Monter"'+(n?'':' disabled')+'>▲</button><button type="button" class="tsMv" data-d="'+n+'" title="Descendre"'+(n<s.length-1?'':' disabled')+'>▼</button><button type="button" data-r="'+n+'" title="Retirer">✖</button></div>';}).join('');
var cur=(window.__tkInt&&x.k==='int')?(window.__tkInt.get(x.id)||{}).status:a.status;doneBox.innerHTML=(s.length&&d===s.length&&cur!=='Termine'&&cur!=='Archive')?'<button type="button" id="tsFinish" class="ok">✅ Tout est coché : marquer la tâche terminée</button>':'';}
paint();
async function commit(next){if(busy)return;if(!can('edit'))return;busy=true;try{await setSubs(x,next);}catch(e){say('Enregistrement impossible : '+((e&&e.message)||e));}finally{busy=false;paint();try{renderTaskReminders();}catch(e2){globalThis.__mgtC&&globalThis.__mgtC(65,e2)}}}
function addItems(txts){var s=getSubs(x),have={};s.forEach(function(i){have[String(i.t).trim().toLowerCase()]=1;});var n=0;txts.forEach(function(t){t=String(t||'').trim();if(!t||have[t.toLowerCase()])return;have[t.toLowerCase()]=1;s.push({id:uid(),t:t,done:false});n++;});if(n)commit(s);return n;}
m.querySelector('#tsAdd').onclick=function(){var i=m.querySelector('#tsNew');var n=addItems(String(i.value||'').split(/\n|;/));if(n>1)say(n+' étapes ajoutées.');i.value='';i.focus();};
m.querySelector('#tsNew').onkeydown=function(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();m.querySelector('#tsAdd').click();}};
m.querySelector('#tsTpl').onclick=function(){pickTemplate(function(tp){var n=addItems(tp.items);say(n?n+' étape(s) ajoutée(s).':'Ces étapes existent déjà.');});};
m.querySelector('#tsSave').onclick=function(){var s=getSubs(x);if(!s.length){say('Ajoutez d’abord des sous-tâches.');return;}if(!can('create'))return;var nm=prompt('Nom du modèle (visible par toute l’équipe) :',x.label&&x.k==='int'?'':'');if(!nm||!nm.trim())return;window.__tkInt.saveTemplate({name:nm,type:x.type,items:s.map(function(i){return i.t;})}).then(function(ok){say(ok?'Modèle « '+nm.trim()+' » enregistré.':'Enregistrement du modèle impossible.');});};
m.onclick=function(e){var t=e.target;if(t===m||t.closest('[data-x]')){m.remove();return;}
var c=t.closest('[data-t]'),r=t.closest('[data-r]'),ed=t.closest('[data-e]'),up=t.closest('[data-u]'),dn=t.closest('[data-d]');
if(ed){var s3=getSubs(x),i3=+ed.dataset.e;if(s3[i3]){MGT_DLG.saisir('Modifier l’étape :',s3[i3].t).then(function(nt){if(nt!==null&&nt.trim()&&s3[i3]){s3[i3].t=nt.trim();commit(s3);}});}}
else if(up&&!up.disabled){var s4=getSubs(x),i4=+up.dataset.u;if(i4>0){var tmp=s4[i4-1];s4[i4-1]=s4[i4];s4[i4]=tmp;commit(s4);}}
else if(dn&&!dn.disabled){var s5=getSubs(x),i5=+dn.dataset.d;if(i5<s5.length-1){var tmp2=s5[i5+1];s5[i5+1]=s5[i5];s5[i5]=tmp2;commit(s5);}}
else if(c){var s=getSubs(x);s[+c.dataset.t].done=!s[+c.dataset.t].done;commit(s);}
else if(r){var s2=getSubs(x);s2.splice(+r.dataset.r,1);commit(s2);}
else if(t.closest('#tsFinish')){var id=x.k==='int'?'int-'+x.id:x.eid;m.remove();try{window.__tk.patch(id,{status:'Termine'});}catch(e2){say('Changement d’état impossible.');}}};}
window.__tkSubs={label:label,open:openSubs,pickTemplate:pickTemplate};
})();
