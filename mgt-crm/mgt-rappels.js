/* ===== Rappels à l'heure prévue, tâches répétées chaque jour, dates des relances de devis =====
   Repris du CRM de l'associé (V4.6.7.T5 et T6) et adapté à GTM Groupe :
   - rappel (bandeau, vibration, notification du téléphone) à l'heure de début de la tâche
     (08:00 sans heure), ou 10 min / 30 min / 1 h / la veille avant ; « Dans 10 min » pour le repousser ;
   - tâche répétée « chaque jour » : terminée, elle est recréée pour le lendemain (une seule fois) ;
   - les relances automatiques de devis ont une date fixe (elles se décalaient chaque jour).
   Les rappels déjà affichés sont retenus sur l'appareil. */
(function(){'use strict';
var FK='mgt_t5_fired_v1',SK='mgt_t5_snooze_v1',tried={},occupe=false;
function ls(k){try{var v=JSON.parse(localStorage.getItem(k)||'{}');return v&&typeof v==='object'?v:{};}catch(e){return {};}}
function sv(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(120,e)}}
function fld(a,k){var v=a[k];if((v===undefined||v===null||v==='')&&a._int)v=a._int[k];return v===undefined||v===null?'':String(v);}
function stt(a){return String(norm(a.status||'En attente'));}
function fini(a){var s=stt(a);return s.indexOf('termine')>=0||s.indexOf('realise')>=0;}
function ouvert(a){var s=stt(a);return !(fini(a)||s.indexOf('archive')>=0);}
function hm(a){var m=/^(\d{1,2}):(\d{2})/.exec(String(a.startTime||a.time||'').trim());return m?[+m[1],+m[2]]:[8,0];}
function candidats(){var out=[];
  try{CLIENTS.forEach(function(c){var l=planningList(c);for(var i=0;i<l.length;i++){var it=l[i];if(it&&it.id&&((it.remind!==undefined&&it.remind!=='')||it.repeat))out.push(Object.assign({client:c,eventId:String(it.id),_from:'planning',source:'manuel'},it));}});}catch(e){}
  try{(window.__tkIntActions?window.__tkIntActions():[]).forEach(function(a){var t=a._int||{};if(t.remind||t.repeat)out.push(a);});}catch(e){}
  return out;}
function nom(a){try{return(a._from==='internal'||(a.client&&a.client[fields.id]==='__INTERNE__'))?'Interne MGT':(a.client&&a.client[fields.name])||'-';}catch(e){return '-';}}
function titre(a){var t=a._from==='internal'&&window.__tkInt?window.__tkInt.label(a):(a.type?String(a.type).charAt(0).toUpperCase()+String(a.type).slice(1):'Tâche');return t+(a.objective?' — '+a.objective:'');}
/* ---------- rappels ---------- */
function scruter(){try{
  var now=Date.now(),faits=ls(FK),rep=ls(SK),dus=[];
  candidats().forEach(function(a){var r=fld(a,'remind');if(r===''||!ouvert(a)||!a.date)return;var d=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(a.date));if(!d)return;var t=hm(a),ev=new Date(+d[1],+d[2]-1,+d[3],t[0],t[1]).getTime(),dec=ev-(+r)*60000,cle=a.eventId+'|'+a.date+'|'+t.join(':')+'|'+r;
    if(rep[cle]){if(now<rep[cle])return;}else if(faits[cle]||now<dec||now-dec>86400000)return;
    dus.push({a:a,cle:cle,ev:ev});});
  if(!dus.length)return;
  dus.forEach(function(x){faits[x.cle]=now;delete rep[x.cle];});
  Object.keys(faits).forEach(function(k){if(now-faits[k]>30*86400000)delete faits[k];});
  sv(FK,faits);sv(SK,rep);montrer(dus);}catch(e){}}
function bandeau(){var b=document.getElementById('t5Banner');if(!b){b=document.createElement('div');b.id='t5Banner';b.setAttribute('role','alert');b.addEventListener('click',clic);document.body.appendChild(b);}return b;}
function quand(x){var d=new Date(x.ev),p=function(n){return('0'+n).slice(-2);};return p(d.getDate())+'/'+p(d.getMonth()+1)+' à '+p(d.getHours())+':'+p(d.getMinutes());}
function montrer(dus){var b=bandeau(),n=0;
  dus.forEach(function(x){if([].some.call(b.children,function(r){return r.dataset.k===x.cle;}))return;if(b.children.length>=5)return;n++;var r=document.createElement('div');r.className='t5Row';r.dataset.k=x.cle;r.dataset.id=x.a.eventId;
    r.innerHTML='<div class="t5T">⏰ '+esc(titre(x.a))+'</div><div class="t5M">'+esc(nom(x.a))+' · prévu le '+esc(quand(x))+'</div><div class="t5A"><button type="button" data-t5="open">Ouvrir</button><button type="button" class="t5S" data-t5="snz">Dans 10 min</button><button type="button" class="t5S" data-t5="ok">OK</button></div>';b.appendChild(r);});
  if(!n)return;
  try{if(navigator.vibrate)navigator.vibrate([200,100,200]);}catch(e){}
  try{if('Notification' in window&&Notification.permission==='granted'){var t0=dus[0];new Notification('MGT — Rappel',{body:titre(t0.a)+'\n'+nom(t0.a)+(dus.length>1?'\n+ '+(dus.length-1)+' autre(s)':''),tag:'mgt-rappel'});}}catch(e){}}
function clic(e){var btn=e.target.closest('[data-t5]');if(!btn)return;var row=btn.closest('.t5Row'),k=row.dataset.k,id=row.dataset.id,act=btn.dataset.t5;
  if(act==='snz'){var s=ls(SK);s[k]=Date.now()+10*60000;sv(SK,s);}
  if(act==='open'){try{var all=[];try{all=allPlanningActions();}catch(x){}try{all=all.concat(window.__tkIntActions());}catch(x){}var a=all.filter(function(z){return String(z.eventId)===id;})[0];if(a){calendarActionMap[a.eventId]=a;if(a._from==='internal'&&window.__tkInt)window.__tkInt.edit(a._int);else openTaskDetail(a);}}catch(x){}}
  row.remove();}
/* ---------- répétition chaque jour ---------- */
function plusJours(iso,n){var d=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));if(!d)return '';return dateToInput(new Date(+d[1],+d[2]-1,+d[3]+n));}
function lendemain(a){var base=fld(a,'dueDate')||fld(a,'date'),nx=plusJours(base,1),td=dateToInput(new Date());if(!nx||nx<=td)nx=plusJours(td,1);return nx;}
function idBase(id){return String(id).replace(/^int-/,'').replace(/^R/,'').split('~')[0];}
function peutModifier(){try{return !(typeof window.CRM_CAN==='function'&&!window.CRM_CAN('communication','edit'));}catch(e){return true;}}
async function recreer(a){var nx=lendemain(a),nid='R'+idBase(a._from==='internal'&&a._int?a._int.id:a.eventId)+'~'+nx;
  if(a._from==='internal'){var API=window.__tkInt,t=a._int;if(!API||!t)return;
    if(!API.get(nid)){var o=Object.assign({},t);['id','updated','updatedBy','created','createdBy','deleted','doneAt','dueDate','repeatDone','files','addedBy'].forEach(function(k){delete o[k];});o.id=nid;o.status='En attente';o.date=nx;o.repeat='daily';if(Array.isArray(o.subs))o.subs=o.subs.map(function(x){return Object.assign({},x,{done:false});});await API.add(o);}
    await API.patch(a,{repeatDone:'1'});return;}
  var c=CLIENTS.find(function(x){return String(x[fields.id])===String(a.client[fields.id]);})||a.client,p=planningPatchFor(c),i=p.list.findIndex(function(x){return String((x&&x.id)||'')===String(a.eventId);});if(i<0)return;var cur=p.list[i],metas=[];
  if(!p.list.some(function(x){return String((x&&x.id)||'')===nid;})){p.list.push({id:nid,date:nx,offerId:cur.offerId||'',type:cur.type||'',priority:cur.priority||'',status:'En attente',commercial:cur.commercial||'',objective:cur.objective||'',motif:'',startTime:cur.startTime||'',endTime:cur.endTime||'',remind:cur.remind||'',repeat:'daily',photoName:'',photoData:''});metas.push({eventId:nid,mode:'add'});}
  p.list[i]=Object.assign({},cur,{repeatDone:'1'});metas.push({eventId:String(cur.id),mode:'edit'});
  await commitPlanning(c,p.patch,p.list,metas);}
function repeter(){if(occupe||!peutModifier())return;occupe=true;(async function(){try{
  var l=candidats().filter(function(a){return fld(a,'repeat')==='daily'&&fini(a)&&!fld(a,'repeatDone')&&!tried[a.eventId];}).slice(0,20);
  for(var i=0;i<l.length;i++){tried[l[i].eventId]=1;try{await recreer(l[i]);}catch(e){try{console.error(e);}catch(x){}}}
  if(l.length){try{renderTaskReminders();}catch(e){}}}finally{occupe=false;}})();}
/* ---------- détail d'une tâche client : réglage du rappel et de la répétition ---------- */
function opts(L,v){return L.map(function(o){return'<option value="'+o[0]+'"'+(String(v)===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('');}
var R=window.__tkRappels||{rappels:[['','Aucun rappel']],repete:[['','Ne pas répéter']]};
var detail=window.openTaskDetail;
if(typeof detail==='function')window.openTaskDetail=function(a){var r=detail.apply(this,arguments);
  try{if(!a||!ouvert(a)||a._from==='internal')return r;var body=document.getElementById('taskDetailBody');if(!body||body.querySelector('#t5Box'))return r;
    var box=document.createElement('div');box.id='t5Box';
    box.innerHTML='<b>⏰ Rappel et répétition</b><label>Rappel<select id="t5Rem">'+opts(R.rappels,fld(a,'remind'))+'</select></label><label>Répétition<select id="t5Rep">'+opts(R.repete,fld(a,'repeat'))+'</select></label><div class="t5H">Le rappel part à l’heure de début de la tâche (08:00 si aucune heure n’est indiquée). Une tâche répétée est recréée pour le lendemain dès qu’elle est terminée.</div><div class="t5Btns">'+(peutModifier()?'<button type="button" id="t5Save">Enregistrer</button>':'')+(('Notification' in window)&&Notification.permission==='default'?'<button type="button" class="t5S" id="t5Notif">🔔 Activer les notifications du téléphone</button>':'')+'</div>';
    body.appendChild(box);
    var sb=box.querySelector('#t5Save');if(sb)sb.onclick=function(){var f={remind:box.querySelector('#t5Rem').value,repeat:box.querySelector('#t5Rep').value};calendarActionMap[a.eventId]=a;try{window.__tk.patch(a.eventId,f);a.remind=f.remind;a.repeat=f.repeat;toast('Rappel enregistré.');}catch(e){toast('Enregistrement impossible.');}};
    var nb=box.querySelector('#t5Notif');if(nb)nb.onclick=async function(){try{var p=await Notification.requestPermission();nb.textContent=p==='granted'?'🔔 Notifications activées':'🔕 Notifications refusées';nb.disabled=true;}catch(e){}};
  }catch(e){}return r;};
/* ---------- relances automatiques de devis : date fixe à partir de l'envoi ---------- */
var q=window.quoteAutoActions;
if(typeof q==='function')window.quoteAutoActions=function(c){var r=q.apply(this,arguments);try{r.forEach(function(a){if(!a||!a.offer)return;var sent=parseDateValue(quoteSentDate(a.offer));if(!sent)return;var o=String(norm(a.objective||''));
  if(o.indexOf('negociation')>=0)a.date=dateToInput(addDays(sent,7));else if(o.indexOf('sans reponse')>=0)a.date=dateToInput(addDays(sent,16));});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(134,e)}return r;};
window.__t5={scan:scruter,recur:repeter,cands:candidats};
setInterval(scruter,30000);setInterval(repeter,60000);
setTimeout(function(){scruter();repeter();},9000);
document.addEventListener('visibilitychange',function(){if(!document.hidden)setTimeout(function(){scruter();repeter();},1500);});
})();
