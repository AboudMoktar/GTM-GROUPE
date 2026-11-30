// ============================================================
// FICHES EXCEL ET PDF — STATISTIQUES ET HISTORIQUE (TEK-TREND et GADH)
// ============================================================
// Une même fiche, en Excel (.xlsx) ou en PDF (2 pages maximum) :
//  - TEK-TREND : statistiques / historique sur une période (production, rendement, opératrices)
//                et fiche d'un jour (production heure par heure, par opératrice) ;
//  - GADH      : statistiques / historique sur une période (pièces retournées par jour et par
//                référence) et fiche d'un jour (pièces par référence + personnel du jour).
// Lecture seule : aucune donnée n'est modifiée ici.

function rpFr(iso){ return iso ? iso.split('-').reverse().join('/') : ''; }
function rpN(n){ return (Number(n) || 0).toLocaleString('fr-FR'); }
function rpPct(n){ return n === null || n === undefined || isNaN(n) ? '—' : Math.round(n) + ' %'; }
function rpJours(debut, fin, max){
  const out = [], d = new Date(debut + 'T00:00:00'), f = new Date(fin + 'T00:00:00');
  if(isNaN(d) || isNaN(f)) return out;
  while(d <= f && out.length < (max || 370)){ out.push(toISODateLocal(d)); d.setDate(d.getDate() + 1); }
  return out;
}
function rpPeriodeTxt(d, f){ return d === f ? 'le ' + rpFr(d) : 'du ' + rpFr(d) + ' au ' + rpFr(f); }
function rpNomFichier(soc, quoi, d, f){ return (soc === 'gadh' ? 'GADH' : 'TEK-TREND') + '_' + quoi + '_' + (d === f ? d : d + '_au_' + f); }
// Regroupe des lignes jour par jour en semaines (au-delà de 31 jours, pour tenir sur 2 pages).
function rpParSemaine(jours, champs){
  const sem = {}, ordre = [];
  jours.forEach(j => {
    const d = new Date(j.iso + 'T00:00:00'), lun = new Date(d); lun.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const k = toISODateLocal(lun);
    if(!sem[k]){ sem[k] = {iso:k, fin:j.iso, nb:0}; champs.forEach(c => { sem[k][c] = 0; }); ordre.push(k); }
    const s = sem[k]; s.fin = j.iso; s.nb++; champs.forEach(c => { s[c] += Number(j[c]) || 0; });
  });
  return ordre.map(k => sem[k]);
}

// ---------- Données TEK-TREND ----------
/* Heures et absences d'un jour (30/11/2026) — lecture seule, mêmes règles que l'objectif du jour :
   heures travaillées = somme, créneau par créneau, de la durée × opératrices comptées (getActiveOpCount, qui retire les ABS,
   les absences RH et les postes vacants) ; heures d'absence = postes occupés × durée − heures travaillées ;
   opératrices absentes = statut « absente » du jour (pointage RH ou ABS dans la saisie, comme dans les Statistiques). */
function rpTekHeures(iso, d){
  const slots = getSlotsForDate(iso), ops = getOpsForDate(iso);
  const postes = OP_KEYS.filter((k, i) => typeof isOpActiveOnDate !== 'function' || isOpActiveOnDate(i, iso)).length;
  let hJour = 0, hOps = 0;
  slots.forEach(sl => { const h = (sl.minutes || 60) / 60; hJour += h; hOps += h * getActiveOpCount(sl.label, d); });
  const abs = [], part = [];
  try { const st = typeof rdStatutsOps === 'function' ? rdStatutsOps(iso, d) : [];
    st.forEach((x, i) => { if(!x || x.code === 'vacant') return; if(x.code === 'absente') abs.push(ops[i]); else if(x.code === 'autorisation') part.push(ops[i]); }); } catch(e) {}
  const r1 = v => Math.round(v * 100) / 100;
  return {hJour:r1(hJour), hOps:r1(hOps), hAbs:r1(Math.max(0, postes * hJour - hOps)), postes, abs, part};
}
function rpH(h){ if(h === null || h === undefined || isNaN(h)) return '—'; const m = Math.round(h * 60), hh = Math.floor(m / 60), mm = m % 60; return hh + ' h' + (mm ? ' ' + String(mm).padStart(2, '0') : ''); }
function rpTekPeriode(debut, fin){
  const jours = rpJours(debut, fin, 370).map(iso => {
    const d = getDay(iso), t = computeTotals(d), obj = getObjForDay(d), ops = getOpsForDate(iso), H = obj > 0 ? rpTekHeures(iso, d) : {hJour:0, hOps:0, hAbs:0, postes:0, abs:[], part:[]};
    return {iso, total:t.totalGeneral || 0, obj:obj || 0, arrets:t.arrets || 0, rend:obj > 0 ? t.totalGeneral / obj * 100 : null, perOp:OP_KEYS.map(k => t[k] || 0), ops,
      h:H.hJour, hOps:H.hOps, hJour:H.hJour, hAbs:H.hAbs, abs:H.abs, part:H.part};
  });
  const travailles = jours.filter(j => j.obj > 0), actifs = travailles.filter(j => j.total > 0);
  const parNom = {};
  actifs.forEach(j => j.ops.forEach((nom, i) => { if(nom === '(poste vacant)') return; const o = parNom[nom] || (parNom[nom] = {nom, total:0, jours:0}); o.total += j.perOp[i]; if(j.perOp[i] > 0) o.jours++; }));
  const total = actifs.reduce((s, j) => s + j.total, 0), obj = actifs.reduce((s, j) => s + j.obj, 0);
  const meilleur = actifs.length ? actifs.reduce((a, b) => b.rend > a.rend ? b : a) : null, faible = actifs.length ? actifs.reduce((a, b) => b.rend < a.rend ? b : a) : null;
  // absences par opératrice (jours d'absence entière, jours avec autorisation) sur les jours avec production
  const absNom = {}; actifs.forEach(j => { j.abs.forEach(n => { (absNom[n] = absNom[n] || {nom:n, abs:0, part:0}).abs++; }); j.part.forEach(n => { (absNom[n] = absNom[n] || {nom:n, abs:0, part:0}).part++; }); });
  const heures = actifs.reduce((s, j) => s + j.h, 0), hOps = actifs.reduce((s, j) => s + j.hOps, 0), hAbs = actifs.reduce((s, j) => s + j.hAbs, 0);
  return {debut, fin, jours:actifs, total, obj, arrets:actifs.reduce((s, j) => s + j.arrets, 0), heures, hOps, hAbs, absences:actifs.reduce((s, j) => s + j.abs.length, 0),
    pph:heures > 0 ? total / heures : null, pphOp:hOps > 0 ? total / hOps : null, absNom:Object.values(absNom).sort((a, b) => b.abs - a.abs || b.part - a.part),
    rend:actifs.length ? actifs.reduce((s, j) => s + j.rend, 0) / actifs.length : null, nbTravailles:travailles.length, meilleur, faible,
    classement:Object.values(parNom).sort((a, b) => b.total - a.total)};
}
function rpTekJour(iso){
  const d = getDay(iso), t = computeTotals(d), obj = getObjForDay(d), ops = getOpsForDate(iso), heures = getHoursForDate(iso);
  let cumul = 0;
  const lignes = heures.map(h => { const x = d.hours[h] || {}, v = OP_KEYS.map(k => parseInt(x[k]) || 0), s = v.reduce((a, b) => a + b, 0); cumul += s; return {h, v, s, cumul, obs:x.obs || ''}; });
  return {iso, ops, lignes, total:t.totalGeneral || 0, perOp:OP_KEYS.map(k => t[k] || 0), obj:obj || 0, arrets:t.arrets || 0, rend:obj > 0 ? (t.totalGeneral || 0) / obj * 100 : null};
}

// ---------- Graphique (histogramme + courbe) et analyse de la période — TEK-TREND (30/11/2026) ----------
/* Histogramme : pièces par jour (couleur selon le rendement) et repère de l'objectif ; courbe : rendement du jour (%),
   ligne pointillée à 100 %. SVG autonome : même dessin à l'écran et dans le PDF, recalculé à chaque période. */
function rpGraphique(D, opt){
  opt = opt || {};
  const J = D.jours, W = opt.w || 1000, H = opt.h || 250, g = {l:44, r:44, t:16, b:34}, iw = W - g.l - g.r, ih = H - g.t - g.b;
  if(!J.length) return '';
  const maxQ = Math.max(1, ...J.map(j => Math.max(j.total, j.obj))) * 1.08, maxR = Math.max(120, ...J.map(j => j.rend || 0)) * 1.05;
  const pas = iw / J.length, bw = Math.max(3, Math.min(34, pas * 0.62));
  const x = i => g.l + pas * (i + .5), yQ = v => g.t + ih - v / maxQ * ih, yR = v => g.t + ih - v / maxR * ih;
  const coul = r => r === null ? '#94A3B8' : r >= 90 ? '#16A34A' : r >= 70 ? '#1D6FE5' : '#DC2626';
  const tick = n => { const p = Math.pow(10, Math.floor(Math.log10(n))), m = n / p; return (m <= 2 ? 0.5 : m <= 5 ? 1 : 2) * p; };
  const tq = tick(maxQ / 1.08), tr = 20, every = Math.ceil(J.length / 26);
  let s = `<svg class="rp-graph" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Production et rendement par jour" style="width:100%;height:auto;display:block;font-family:Arial,Helvetica,sans-serif">`;
  for(let v = 0; v <= maxQ; v += tq) s += `<line x1="${g.l}" x2="${W - g.r}" y1="${yQ(v).toFixed(1)}" y2="${yQ(v).toFixed(1)}" stroke="#E5EBF2" stroke-width="1"/><text x="${g.l - 6}" y="${(yQ(v) + 3.5).toFixed(1)}" font-size="10" fill="#64748B" text-anchor="end">${rpN(v)}</text>`;
  for(let v = 0; v <= maxR; v += tr) s += `<text x="${W - g.r + 6}" y="${(yR(v) + 3.5).toFixed(1)}" font-size="10" fill="#B45309">${v} %</text>`;
  s += `<line x1="${g.l}" x2="${W - g.r}" y1="${yR(100).toFixed(1)}" y2="${yR(100).toFixed(1)}" stroke="#F08A12" stroke-width="1.2" stroke-dasharray="5 4"/>`;
  J.forEach((j, i) => {
    const h = Math.max(0, g.t + ih - yQ(j.total));
    s += `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${yQ(j.total).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${coul(j.rend)}" opacity=".88"><title>${rpFr(j.iso)} : ${rpN(j.total)} pièces / objectif ${rpN(j.obj)} (${rpPct(j.rend)})</title></rect>`;
    if(j.obj) s += `<line x1="${(x(i) - bw / 2 - 2).toFixed(1)}" x2="${(x(i) + bw / 2 + 2).toFixed(1)}" y1="${yQ(j.obj).toFixed(1)}" y2="${yQ(j.obj).toFixed(1)}" stroke="#0B2C5F" stroke-width="2"/>`;
    if(i % every === 0) s += `<text x="${x(i).toFixed(1)}" y="${H - g.b + 14}" font-size="10" fill="#475569" text-anchor="middle">${j.iso.slice(8, 10)}/${j.iso.slice(5, 7)}</text>`;
  });
  const pts = J.map((j, i) => j.rend === null ? null : x(i).toFixed(1) + ',' + yR(j.rend).toFixed(1)).filter(Boolean);
  if(pts.length > 1) s += `<polyline points="${pts.join(' ')}" fill="none" stroke="#F08A12" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
  J.forEach((j, i) => { if(j.rend !== null) s += `<circle cx="${x(i).toFixed(1)}" cy="${yR(j.rend).toFixed(1)}" r="3.2" fill="#fff" stroke="#F08A12" stroke-width="2"/>`; });
  const lg = [['#16A34A', 'rendement ≥ 90 %'], ['#1D6FE5', '70 à 90 %'], ['#DC2626', '< 70 %']];
  s += `<g font-size="10.5" fill="#334155">${lg.map((l, k) => `<rect x="${g.l + k * 120}" y="${H - 12}" width="10" height="10" rx="2" fill="${l[0]}"/><text x="${g.l + 14 + k * 120}" y="${H - 3}">${l[1]}</text>`).join('')}
    <line x1="${g.l + 370}" x2="${g.l + 386}" y1="${H - 7}" y2="${H - 7}" stroke="#0B2C5F" stroke-width="2"/><text x="${g.l + 390}" y="${H - 3}">objectif</text>
    <line x1="${g.l + 450}" x2="${g.l + 470}" y1="${H - 7}" y2="${H - 7}" stroke="#F08A12" stroke-width="2.4"/><circle cx="${g.l + 460}" cy="${H - 7}" r="3" fill="#fff" stroke="#F08A12" stroke-width="2"/><text x="${g.l + 476}" y="${H - 3}">rendement (%, échelle de droite)</text></g>`;
  return s + '</svg>';
}
/* Analyse de la période (clôture du mois) : phrases calculées à partir des chiffres de la période, sans rien modifier. */
function rpPeriodeMois(debut, fin){
  if(debut.slice(8) !== '01' || debut.slice(0, 7) !== fin.slice(0, 7)) return false;
  const d = new Date(fin + 'T00:00:00'); d.setDate(d.getDate() + 1);
  return toISODateLocal(d).slice(8) === '01' || fin === getTodayISO();
}
function rpAnalyse(D){
  const A = [], J = D.jours; if(!J.length) return {titre:'Analyse de la période', points:[{k:'info', t:'Aucune production enregistrée sur la période.'}], actions:[]};
  const mois = rpPeriodeMois(D.debut, D.fin), MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const titre = mois ? 'Analyse de clôture du mois — ' + MOIS[+D.debut.slice(5, 7) - 1] + ' ' + D.debut.slice(0, 4) + (D.fin === getTodayISO() && toISODateLocal(new Date(new Date(D.fin + 'T00:00:00').getTime() + 864e5)).slice(8) !== '01' ? ' (au ' + rpFr(D.fin) + ')' : '') : 'Analyse de la période';
  const tauxObj = D.obj ? D.total / D.obj * 100 : null, ecart = D.total - D.obj;
  A.push({k:tauxObj >= 95 ? 'ok' : tauxObj >= 85 ? 'warn' : 'bad', t:`Production de ${rpN(D.total)} pièces pour un objectif de ${rpN(D.obj)} : ${rpPct(tauxObj)} de l'objectif (${ecart >= 0 ? '+' : ''}${rpN(ecart)} pièces), sur ${J.length} jour(s) de production.`});
  const bons = J.filter(j => j.rend >= 90), faibles = J.filter(j => j.rend !== null && j.rend < 70);
  A.push({k:D.rend >= 90 ? 'ok' : D.rend >= 80 ? 'warn' : 'bad', t:`Rendement moyen ${rpPct(D.rend)} : ${bons.length} jour(s) à 90 % ou plus, ${faibles.length} jour(s) sous 70 %${faibles.length ? ' (' + faibles.slice(0, 6).map(j => rpFr(j.iso).slice(0, 5)).join(', ') + (faibles.length > 6 ? '…' : '') + ')' : ''}.`});
  if(J.length >= 4){
    const m = Math.floor(J.length / 2), moy = a => a.reduce((s, j) => s + (j.rend || 0), 0) / a.length, r1 = moy(J.slice(0, m)), r2 = moy(J.slice(m)), dlt = r2 - r1;
    A.push({k:dlt >= 2 ? 'ok' : dlt <= -2 ? 'bad' : 'info', t:`Tendance : ${Math.abs(dlt) < 2 ? 'rendement stable' : dlt > 0 ? 'rendement en progression' : 'rendement en baisse'} entre la première moitié (${rpPct(r1)}) et la seconde moitié de la période (${rpPct(r2)}), ${dlt >= 0 ? '+' : ''}${Math.round(dlt)} point(s).`});
  }
  const sem = rpParSemaine(J, ['total', 'obj']).filter(x => x.obj > 0).map(x => Object.assign(x, {r:x.total / x.obj * 100}));
  if(sem.length >= 2){ const b = sem.reduce((a, c) => c.r > a.r ? c : a), f = sem.reduce((a, c) => c.r < a.r ? c : a);
    A.push({k:'info', t:`Meilleure semaine : du ${rpFr(b.iso)} (${rpPct(b.r)}, ${rpN(b.total)} pièces) ; semaine la plus faible : du ${rpFr(f.iso)} (${rpPct(f.r)}, ${rpN(f.total)} pièces).`}); }
  const ref = typeof getObjHoraireOp === 'function' ? getObjHoraireOp() : null;
  const f1 = v => (Math.round(v * 10) / 10).toLocaleString('fr-FR');
  if(D.heures > 0) A.push({k:ref && D.pphOp < ref * 0.9 ? 'warn' : 'ok', t:`Heures travaillées : ${rpH(D.heures)} sur ${J.length} jour(s) (${rpH(D.heures / J.length)} par jour en moyenne), soit ${f1(D.pph)} pièces par heure pour la ligne${D.pphOp ? ' et ' + f1(D.pphOp) + ' pièces par heure et par opératrice présente' : ''}${ref && D.pphOp ? ' (cadence de référence ' + ref + ' pièces/h : ' + rpPct(D.pphOp / ref * 100) + ')' : ''}.`});
  const dispo = D.hOps + D.hAbs, tAbs = dispo > 0 ? D.hAbs / dispo * 100 : 0, plus = D.absNom[0];
  A.push({k:tAbs > 8 ? 'bad' : tAbs > 3 ? 'warn' : 'ok', t:D.hAbs > 0 ? `Absences : ${rpH(D.hAbs)} d'absence (${rpPct(tAbs)} des heures disponibles), ${D.absences} jour(s)-opératrice d'absence entière${plus && plus.abs ? ' ; la plus concernée : ' + plus.nom + ' (' + plus.abs + ' j' + (plus.part ? ', ' + plus.part + ' autorisation(s)' : '') + ')' : ''}. L'objectif a été réduit d'autant.` : 'Absences : aucune heure d\'absence sur les jours de production.'});
  const sam = J.filter(j => new Date(j.iso + 'T12:00:00').getDay() === 6), sem5 = J.filter(j => new Date(j.iso + 'T12:00:00').getDay() !== 6);
  if(sam.length && sem5.length){ const rs = sam.reduce((s, j) => s + j.total, 0) / Math.max(1, sam.reduce((s, j) => s + j.obj, 0)) * 100, rw = sem5.reduce((s, j) => s + j.total, 0) / Math.max(1, sem5.reduce((s, j) => s + j.obj, 0)) * 100;
    A.push({k:'info', t:`Samedis : ${rpPct(rs)} de l'objectif (${sam.length} samedi${sam.length > 1 ? 's' : ''}), contre ${rpPct(rw)} du lundi au vendredi.`}); }
  const cl = D.classement.filter(o => o.jours > 0).map(o => Object.assign({}, o, {moy:o.total / o.jours})).sort((a, b) => b.moy - a.moy);
  if(cl.length >= 2) A.push({k:'info', t:`Opératrices : meilleure moyenne ${cl[0].nom} (${Math.round(cl[0].moy)} pièces par jour travaillé), plus faible ${cl[cl.length - 1].nom} (${Math.round(cl[cl.length - 1].moy)}).`});
  if(D.arrets) A.push({k:'warn', t:`Pertes / arrêts signalés : ${rpN(D.arrets)} sur la période.`});
  // points d'action
  const act = [];
  if(D.rend !== null && D.rend < 85) act.push('Rendement sous 85 % : revoir les jours faibles' + (faibles.length ? ' (' + faibles.slice(0, 4).map(j => rpFr(j.iso).slice(0, 5)).join(', ') + ')' : '') + ' avec la cheffe de ligne : causes, équilibrage des postes, arrêts.');
  if(tAbs > 5) act.push('Absentéisme de ' + rpPct(tAbs) + ' : prévoir des remplaçantes ou la polyvalence sur les postes clés' + (plus && plus.abs ? ', suivre la situation de ' + plus.nom : '') + '.');
  if(ref && D.pphOp && D.pphOp < ref * 0.9) act.push('Productivité horaire inférieure à la cadence de référence : vérifier les temps de gamme et les pertes entre postes.');
  if(J.length >= 4){ const m = Math.floor(J.length / 2), moy = a => a.reduce((s, j) => s + (j.rend || 0), 0) / a.length; if(moy(J.slice(m)) < moy(J.slice(0, m)) - 2) act.push('Baisse en fin de période : identifier la cause (modèle, absences, matières) avant le mois suivant.'); }
  if(!act.length) act.push('Objectifs tenus : maintenir l\'organisation actuelle et partager les bonnes pratiques des meilleures journées.');
  return {titre, points:A, actions:act, mois};
}

// ---------- Données GADH ----------
function rpGadhPeriode(debut, fin){
  const parRef = {}, jours = [];
  rpJours(debut, fin, 370).forEach(iso => {
    const r = cmdRetourGadhParRefDuJour(iso), t = Object.values(r).reduce((a, q) => a + (q || 0), 0);
    if(t > 0) jours.push({iso, total:t, refs:r});
    Object.entries(r).forEach(([rk, q]) => { parRef[rk] = (parRef[rk] || 0) + (q || 0); });
  });
  const total = jours.reduce((s, j) => s + j.total, 0), meilleur = jours.length ? jours.reduce((a, b) => b.total > a.total ? b : a) : null;
  return {debut, fin, jours, total, parRef:gadhRefsTriees(parRef), meilleur, moyenne:jours.length ? total / jours.length : null};
}
function rpGadhPersonnel(iso){
  const out = {total:0, present:0, absents:[], retards:[]};
  try {
    activeGadhEmployees().forEach(([id, e]) => {
      out.total++;
      const r = resolveGadhDayStatus(id, iso), nom = ((e.nom || '') + ' ' + (e.prenom || '')).trim();
      if(r.source === 'periode'){ const t = GADH_ABSENCE_TYPES[r.type]; out.absents.push(nom + ' (' + (t ? t.label : r.type) + ')'); }
      else if(r.source === 'pointage'){
        if(r.statut === 'absent') out.absents.push(nom + ' (absent)');
        else { out.present++; if(r.statut === 'retard') out.retards.push(nom); }
      }
    });
  } catch(e) {}
  return out;
}

// ---------- PDF (fenêtre d'impression, 2 pages maximum) ----------
function rpPdf(soc, titre, sousTitre, corps, nomFichier, paysage){
  const S = SOCIETES[soc] || {nom:soc};
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(nomFichier)}</title><style>
    @page{size:A4 ${paysage ? 'landscape' : 'portrait'};margin:11mm 12mm;}
    *{box-sizing:border-box;} body{font:10.5px Arial,Helvetica,sans-serif;color:#111;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
    .ent{display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:2px solid ${S.couleur || '#0B3C49'};padding-bottom:6px;margin-bottom:10px;}
    .ent h1{font-size:16px;margin:0;} .ent .s{font-size:10.5px;color:#444;margin-top:2px;} .ent .d{font-size:9.5px;color:#666;text-align:right;}
    .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(86px,1fr));gap:6px;margin:0 0 10px;}
    .kpi{border:1px solid #cfd6de;border-radius:6px;padding:6px 8px;background:#f6f8fa;} .kpi b{display:block;font-size:15px;margin-top:2px;} .kpi span{font-size:9px;color:#555;}
    h2{font-size:12px;margin:10px 0 5px;color:${S.couleur || '#0B3C49'};} table{width:100%;border-collapse:collapse;margin-bottom:6px;}
    th{background:${S.couleur || '#0B3C49'};color:#fff;font-size:9.5px;padding:4px 5px;text-align:center;} td{border-bottom:1px solid #dde3e9;padding:3px 5px;font-size:9.8px;}
    td.n,th.n{text-align:right;white-space:nowrap;} td.c{text-align:center;} tr:nth-child(even) td{background:#f7f9fb;} tr.tot td{font-weight:bold;background:#e4eaf0 !important;border-top:1.5px solid #333;}
    .ana{border:1px solid #cfd6de;border-radius:6px;padding:6px 10px;margin:0 0 8px;background:#fbfcfd;} .ana li{margin:3px 0;font-size:10px;line-height:1.35;}
    .ana li.ok::marker{color:#16A34A;} .ana li.warn::marker{color:#D97706;} .ana li.bad::marker{color:#DC2626;} .ana li.info::marker{color:#1D6FE5;} .graph{border:1px solid #dde3e9;border-radius:6px;padding:4px;margin-bottom:6px;}
    .bon{color:#0a7a3a;font-weight:bold;} .mauvais{color:#b42318;font-weight:bold;} .note{font-size:9px;color:#666;margin-top:4px;}
    .deux{display:grid;grid-template-columns:1fr 1fr;gap:12px;} .saut{break-before:page;} table,tr{break-inside:avoid;}
    table.large{break-inside:auto;} table.large td{padding:3px 6px;} table.large td:first-child{white-space:nowrap;} tr.sem td{font-weight:bold;background:#eef2f6 !important;border-bottom:1.5px solid #9aa6b2;}
    /* à l'écran (avant ou après l'impression) : la page A4 au centre, agrandie, et non étirée sur toute la largeur */
    @media screen{html{background:#d9dee5;} body{width:${paysage ? '273mm' : '186mm'};margin:18px auto;padding:10mm 12mm;background:#fff;box-shadow:0 4px 22px rgba(0,0,0,.18);}}
    @media screen and (min-width:1150px){body{zoom:1.3;}}
  </style></head><body>
    <div class="ent"><div style="display:flex;align-items:center;gap:12px;">${typeof logoDocHTML === 'function' ? logoDocHTML(soc, 13, 'margin:0;') : ''}<div><h1>${esc(titre)}</h1><div class="s">${esc(sousTitre)}</div></div></div>
      <div class="d">${esc(S.nom)}<br>Édité le ${rpFr(getTodayISO())}${currentUser ? '<br>par ' + esc(currentUser.nom || currentUser.username) : ''}</div></div>
    ${corps}
    <script>window.onload=function(){setTimeout(function(){window.print();},250);}<\/script></body></html>`;
  const w = window.open('', '_blank');
  if(!w){ showToast('Autorisez les fenêtres pop-up pour créer le PDF'); return; }
  w.document.open(); w.document.write(html); w.document.close();
  showToast('Dans la fenêtre d\'impression, choisissez « Enregistrer au format PDF »');
}
const rpKpi = (lib, val, cls) => `<div class="kpi"><span>${lib}</span><b class="${cls || ''}">${val}</b></div>`;
const rpClsRend = (r) => r === null ? '' : r >= 90 ? 'bon' : r < 70 ? 'mauvais' : '';

// ---------- Excel (.xlsx) ----------
async function rpExcel(nomFichier, feuilles){
  try { await chargerBib('xlsx'); } catch(e) { showToast('Excel indisponible : vérifiez la connexion internet'); return; }
  const wb = XLSX.utils.book_new();
  feuilles.forEach(f => {
    const ws = XLSX.utils.aoa_to_sheet(f.lignes);
    ws['!cols'] = (f.larg || []).map(w => ({wch:w}));
    if(f.fusions) ws['!merges'] = f.fusions.map(([r1, c1, r2, c2]) => ({s:{r:r1, c:c1}, e:{r:r2, c:c2}}));
    XLSX.utils.book_append_sheet(wb, ws, f.nom.slice(0, 31));
  });
  const data = XLSX.write(wb, {bookType:'xlsx', type:'array'});
  const url = URL.createObjectURL(new Blob([data], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const a = document.createElement('a'); a.href = url; a.download = nomFichier + '.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
  showToast('Fichier Excel créé');
}
function rpEnteteExcel(soc, titre, sousTitre){ return [[(SOCIETES[soc] || {}).nom + ' — ' + titre], [sousTitre + ' · édité le ' + rpFr(getTodayISO())], []]; }

// ============================================================
// TEK-TREND — période (statistiques, historique période)
// ============================================================
// Fiche PDF des statistiques : un seul tableau sur toute la largeur. Les lignes des jours se suivent ;
// sous chaque semaine, une ligne de sous-total ; puis le total de la période et le classement.
window.rpTekPeriodePdf = function(debut, fin){
  const D = rpTekPeriode(debut, fin), JS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  // Colonnes des postes : noms des opératrices si l'équipe n'a pas changé sur la période, sinon « Poste n ».
  const cle = (j) => j.ops.join('|'), memes = D.jours.length && D.jours.every(j => cle(j) === cle(D.jours[0]));
  const postes = (D.jours[0] ? D.jours[0].ops : getOpsForDate(fin)).map((n, i) => memes ? n : 'Poste ' + (i + 1));
  const somme = (js, f) => js.reduce((a, j) => a + (Number(f(j)) || 0), 0);
  const ligneTot = (cls, lib, js) => { const t = somme(js, j => j.total), o = somme(js, j => j.obj);
    return `<tr class="${cls}"><td>${lib}</td>${postes.map((_, i) => `<td class="n">${rpN(somme(js, j => j.perOp[i]))}</td>`).join('')}<td class="n">${rpN(t)}</td><td class="n">${rpN(o)}</td><td class="n">${rpPct(o ? t / o * 100 : null)}</td><td class="n">${rpH(somme(js, j => j.h))}</td><td class="n">${somme(js, j => j.abs.length) || ''}</td><td class="n">${somme(js, j => j.arrets) || ''}</td></tr>`; };
  const absTxt = j => j.abs.length + j.part.length ? `<span title="${esc(j.abs.concat(j.part.map(n => n + ' (autorisation)')).join(', '))}">${j.abs.length ? j.abs.length : ''}${j.part.length ? (j.abs.length ? ' + ' : '') + j.part.length + ' aut.' : ''}</span>` : '';
  const semaines = rpParSemaine(D.jours, []), plusieurs = semaines.length > 1;
  let lignes = '';
  semaines.forEach(sm => {
    const js = D.jours.filter(j => j.iso >= sm.iso && j.iso <= sm.fin);
    lignes += js.map(j => `<tr><td>${JS[new Date(j.iso + 'T12:00:00').getDay()]} ${rpFr(j.iso)}</td>${j.perOp.map(v => `<td class="n">${v || ''}</td>`).join('')}<td class="n"><b>${rpN(j.total)}</b></td><td class="n">${rpN(j.obj)}</td><td class="n ${rpClsRend(j.rend)}">${rpPct(j.rend)}</td><td class="n">${rpH(j.h)}</td><td class="n">${absTxt(j)}</td><td class="n">${j.arrets || ''}</td></tr>`).join('');
    if(plusieurs) lignes += ligneTot('sem', 'Semaine du ' + rpFr(sm.iso) + ' (' + js.length + ' j)', js);
  });
  const corps = `<div class="kpis">${rpKpi('Production', rpN(D.total) + ' pcs')}${rpKpi('Objectif cumulé', rpN(D.obj))}${rpKpi('Rendement moyen', rpPct(D.rend), rpClsRend(D.rend))}${rpKpi('Jours avec production', D.jours.length + ' / ' + D.nbTravailles)}${rpKpi('Heures travaillées', rpH(D.heures))}${rpKpi('Heures d\'absence', rpH(D.hAbs), D.hAbs > 0 ? 'mauvais' : '')}${rpKpi('Pièces / heure', D.pph ? (Math.round(D.pph * 10) / 10).toLocaleString('fr-FR') : '—')}${rpKpi('Pertes / arrêts', rpN(D.arrets))}
      ${rpKpi('Meilleur jour', D.meilleur ? rpFr(D.meilleur.iso) + ' · ' + rpPct(D.meilleur.rend) : '—', 'bon')}${rpKpi('Jour le plus faible', D.faible ? rpFr(D.faible.iso) + ' · ' + rpPct(D.faible.rend) : '—', 'mauvais')}</div>
    ${D.jours.length ? '<h2>Production et rendement par jour</h2><div class="graph">' + rpGraphique(D) + '</div>' : ''}
    <h2>Production jour par jour${plusieurs ? ', avec le total de chaque semaine' : ''}</h2>
    <table class="large"><thead><tr><th style="text-align:left;">Date</th>${postes.map(n => `<th class="n">${esc(n)}</th>`).join('')}<th class="n">Total</th><th class="n">Objectif</th><th class="n">Rendement</th><th class="n">Heures</th><th class="n">Absences</th><th class="n">Arrêts</th></tr></thead><tbody>
      ${lignes || `<tr><td colspan="${postes.length + 7}">Aucune production sur cette période</td></tr>`}
      ${D.jours.length ? ligneTot('tot', 'Total de la période', D.jours) : ''}</tbody></table>
    <h2>Classement des opératrices</h2>
    <table class="large"><thead><tr><th>#</th><th style="text-align:left;">Opératrice</th><th class="n">Pièces</th><th class="n">Part</th><th class="n">Jours</th><th class="n">Moyenne par jour</th></tr></thead><tbody>
      ${D.classement.map((o, i) => `<tr><td class="c">${i + 1}${i === 0 ? ' 🏆' : ''}</td><td>${esc(o.nom)}</td><td class="n">${rpN(o.total)}</td><td class="n">${D.total ? Math.round(o.total / D.total * 100) + ' %' : ''}</td><td class="n">${o.jours}</td><td class="n">${o.jours ? rpN(Math.round(o.total / o.jours)) : ''}</td></tr>`).join('') || '<tr><td colspan="6">Aucune donnée</td></tr>'}
      </tbody></table>
    ${D.absNom.length ? `<h2>Absences par opératrice</h2><table><thead><tr><th style="text-align:left;">Opératrice</th><th class="n">Jours d'absence</th><th class="n">Autorisations</th></tr></thead><tbody>
      ${D.absNom.map(o => `<tr><td>${esc(o.nom)}</td><td class="n">${o.abs || ''}</td><td class="n">${o.part || ''}</td></tr>`).join('')}</tbody></table>` : ''}
    ${(() => { const A = rpAnalyse(D); return `<h2>${esc(A.titre)}</h2><div class="ana"><ul style="margin:0;padding-left:16px;">${A.points.map(p => `<li class="${p.k}">${esc(p.t)}</li>`).join('')}</ul>
      <div style="font-weight:bold;font-size:10px;margin:6px 0 2px;">Points d'action</div><ul style="margin:0;padding-left:16px;">${A.actions.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>`; })()}
    <p class="note">Heures travaillées = heures de la journée de travail (créneaux du jour, ex. 8 h 30 en semaine, 4 h le samedi) ; heures d'absence = heures des postes occupés non travaillées (absence, retard, autorisation) ; pièces / heure = production ÷ heures travaillées. Le rendement moyen est la moyenne des rendements des jours avec production. Chaque jour, la production est attribuée à l'opératrice qui occupait réellement le poste.${memes ? '' : ' L\'équipe a changé pendant la période : les colonnes indiquent les postes.'}</p>`;
  rpPdf('tek', 'Statistiques de production', 'Période ' + rpPeriodeTxt(debut, fin), corps, rpNomFichier('tek', 'Statistiques', debut, fin));
};
window.rpTekPeriodeExcel = function(debut, fin){
  const D = rpTekPeriode(debut, fin), T = rpEnteteExcel('tek', 'Statistiques de production', 'Période ' + rpPeriodeTxt(debut, fin));
  const syn = T.concat([['Indicateur', 'Valeur'], ['Production (pièces)', D.total], ['Objectif cumulé', D.obj], ['Rendement moyen (%)', D.rend === null ? '' : Math.round(D.rend * 10) / 10],
    ['Jours avec production', D.jours.length], ['Jours travaillés', D.nbTravailles], ['Heures travaillées', Math.round(D.heures * 100) / 100], ['Heures d\'absence', Math.round(D.hAbs * 100) / 100],
    ['Jours-opératrice d\'absence', D.absences], ['Pièces par heure', D.pph ? Math.round(D.pph * 10) / 10 : ''], ['Pertes / arrêts', D.arrets],
    ['Meilleur jour', D.meilleur ? rpFr(D.meilleur.iso) + ' (' + Math.round(D.meilleur.rend) + ' %)' : ''], ['Jour le plus faible', D.faible ? rpFr(D.faible.iso) + ' (' + Math.round(D.faible.rend) + ' %)' : ''],
    [], ['Classement des opératrices'], ['Rang', 'Opératrice', 'Pièces', 'Part (%)', 'Jours', 'Moyenne par jour']])
    .concat(D.classement.map((o, i) => [i === 0 ? '1 🏆' : i + 1, o.nom, o.total, D.total ? Math.round(o.total / D.total * 1000) / 10 : 0, o.jours, o.jours ? Math.round(o.total / o.jours) : 0]));
  const ops = getOpsForDate(fin);
  const jours = T.concat([['Date', 'Pièces', 'Objectif', 'Rendement (%)', 'Heures', 'H. absence', 'Absentes', 'Arrêts'].concat(ops.map((n, i) => 'Poste ' + (i + 1)))])
    .concat(D.jours.map(j => [rpFr(j.iso), j.total, j.obj, j.rend === null ? '' : Math.round(j.rend * 10) / 10, j.h, j.hAbs, j.abs.concat(j.part.map(n => n + ' (aut.)')).join(', '), j.arrets].concat(j.perOp)))
    .concat([['TOTAL', D.total, D.obj, D.obj ? Math.round(D.total / D.obj * 1000) / 10 : '', Math.round(D.heures * 100) / 100, Math.round(D.hAbs * 100) / 100, D.absences, D.arrets]]);
  const A = rpAnalyse(D), ana = T.concat([[A.titre], []]).concat(A.points.map(p => [p.t])).concat([[], ['Points d\'action']]).concat(A.actions.map(a => ['• ' + a]))
    .concat(D.absNom.length ? [[], ['Absences par opératrice'], ['Opératrice', 'Jours d\'absence', 'Autorisations']].concat(D.absNom.map(o => [o.nom, o.abs, o.part])) : []);
  rpExcel(rpNomFichier('tek', 'Statistiques', debut, fin), [
    {nom:'Synthèse', lignes:syn, larg:[26, 26, 12, 10, 8, 16], fusions:[[0, 0, 0, 5], [1, 0, 1, 5]]},
    {nom:'Par jour', lignes:jours, larg:[12, 10, 10, 13, 9, 10, 26, 8, 10, 10, 10, 10], fusions:[[0, 0, 0, 8], [1, 0, 1, 8]]},
    {nom:'Analyse', lignes:ana, larg:[120, 16, 14], fusions:[[0, 0, 0, 2], [1, 0, 1, 2]]}]);
};

// ============================================================
// TEK-TREND — fiche d'un jour (historique)
// ============================================================
window.rpTekJourPdf = function(iso){
  const D = rpTekJour(iso);
  const corps = `<div class="kpis">${rpKpi('Production du jour', rpN(D.total) + ' pcs')}${rpKpi('Objectif', rpN(D.obj))}${rpKpi('Rendement', rpPct(D.rend), rpClsRend(D.rend))}${rpKpi('Pertes / arrêts', rpN(D.arrets))}</div>
    <h2>Production heure par heure</h2>
    <table><thead><tr><th>Heure</th>${D.ops.map(n => `<th class="n">${esc(n)}</th>`).join('')}<th class="n">Total heure</th><th class="n">Cumul</th><th>Observations</th></tr></thead><tbody>
    ${D.lignes.map(l => `<tr><td>${esc(l.h)}</td>${l.v.map(v => `<td class="n">${v || ''}</td>`).join('')}<td class="n"><b>${l.s || ''}</b></td><td class="n">${l.cumul}</td><td>${esc(l.obs)}</td></tr>`).join('')}
    <tr class="tot"><td>Total</td>${D.perOp.map(v => `<td class="n">${rpN(v)}</td>`).join('')}<td class="n">${rpN(D.total)}</td><td class="n">—</td><td>Objectif : ${rpN(D.obj)}</td></tr></tbody></table>
    <h2>Part de chaque opératrice</h2>
    <table><thead><tr><th>Opératrice</th><th class="n">Pièces</th><th class="n">Part de l'équipe</th></tr></thead><tbody>
    ${D.ops.map((n, i) => `<tr><td>${esc(n)}</td><td class="n">${rpN(D.perOp[i])}</td><td class="n">${D.total ? Math.round(D.perOp[i] / D.total * 100) + ' %' : ''}</td></tr>`).join('')}</tbody></table>`;
  rpPdf('tek', 'Fiche de production du jour', rpFr(iso), corps, rpNomFichier('tek', 'Jour', iso, iso));
};
window.rpTekJourExcel = function(iso){
  const D = rpTekJour(iso), T = rpEnteteExcel('tek', 'Fiche de production du jour', rpFr(iso));
  const l = T.concat([['Production', D.total, 'Objectif', D.obj, 'Rendement (%)', D.rend === null ? '' : Math.round(D.rend * 10) / 10, 'Arrêts', D.arrets], [],
    ['Heure'].concat(D.ops).concat(['Total heure', 'Cumul', 'Observations'])])
    .concat(D.lignes.map(x => [x.h].concat(x.v).concat([x.s, x.cumul, x.obs])))
    .concat([['TOTAL'].concat(D.perOp).concat([D.total, '', 'Objectif : ' + D.obj])]);
  rpExcel(rpNomFichier('tek', 'Jour', iso, iso), [{nom:'Jour ' + rpFr(iso).replace(/\//g, '-'), lignes:l, larg:[14, 14, 14, 14, 14, 12, 10, 30], fusions:[[0, 0, 0, 7], [1, 0, 1, 7]]}]);
};

// ============================================================
// GADH — période (statistiques) et jour (historique)
// ============================================================
window.rpGadhPeriodePdf = function(debut, fin){
  const D = rpGadhPeriode(debut, fin), semaines = D.jours.length > 31;
  const lignes = semaines ? rpParSemaine(D.jours, ['total']).map(s => ({lib:'Semaine du ' + rpFr(s.iso), nb:s.nb, total:s.total})) : D.jours.map(j => ({lib:rpFr(j.iso), total:j.total}));
  const corps = `<div class="kpis">${rpKpi('Pièces retournées', rpN(D.total) + ' pcs')}${rpKpi('Jours avec retours', D.jours.length)}${rpKpi('Moyenne par jour', D.moyenne === null ? '—' : rpN(Math.round(D.moyenne)))}${rpKpi('Meilleur jour', D.meilleur ? rpFr(D.meilleur.iso) + ' · ' + rpN(D.meilleur.total) : '—', 'bon')}${rpKpi('Références', D.parRef.length)}</div>
    <div class="deux"><div><h2>Pièces retournées ${semaines ? 'par semaine' : 'par jour'}</h2>
      <table><thead><tr><th>${semaines ? 'Semaine' : 'Date'}</th><th class="n">Pièces</th><th class="n">Part</th></tr></thead><tbody>
      ${lignes.map(l => `<tr><td>${l.lib}${l.nb ? ' <span style="color:#777">(' + l.nb + ' j)</span>' : ''}</td><td class="n">${rpN(l.total)}</td><td class="n">${D.total ? Math.round(l.total / D.total * 100) + ' %' : ''}</td></tr>`).join('') || '<tr><td colspan="3">Aucune pièce retournée sur la période</td></tr>'}
      <tr class="tot"><td>Total</td><td class="n">${rpN(D.total)}</td><td class="n">100 %</td></tr></tbody></table></div>
    <div><h2>Pièces par référence</h2>
      <table><thead><tr><th>Référence</th><th class="n">Pièces</th><th class="n">Part</th></tr></thead><tbody>
      ${D.parRef.map(([rk, q]) => `<tr><td>${esc(gadhRefName(rk))}</td><td class="n">${rpN(q)}</td><td class="n">${D.total ? Math.round(q / D.total * 100) + ' %' : ''}</td></tr>`).join('') || '<tr><td colspan="3">—</td></tr>'}
      </tbody></table>
      <p class="note">Pièces assemblées et retournées à TEK-TREND (étape « Retour TEK-TREND » du suivi des commandes).</p></div></div>`;
  rpPdf('gadh', 'Statistiques de production', 'Période ' + rpPeriodeTxt(debut, fin), corps, rpNomFichier('gadh', 'Statistiques', debut, fin));
};
window.rpGadhPeriodeExcel = function(debut, fin){
  const D = rpGadhPeriode(debut, fin), T = rpEnteteExcel('gadh', 'Statistiques de production', 'Période ' + rpPeriodeTxt(debut, fin));
  const syn = T.concat([['Indicateur', 'Valeur'], ['Pièces retournées', D.total], ['Jours avec retours', D.jours.length], ['Moyenne par jour', D.moyenne === null ? '' : Math.round(D.moyenne)],
    ['Meilleur jour', D.meilleur ? rpFr(D.meilleur.iso) + ' (' + D.meilleur.total + ' pièces)' : ''], [], ['Pièces par référence'], ['Référence', 'Pièces', 'Part (%)']])
    .concat(D.parRef.map(([rk, q]) => [gadhRefName(rk), q, D.total ? Math.round(q / D.total * 1000) / 10 : 0]));
  const refs = D.parRef.map(([rk]) => rk);
  const jours = T.concat([['Date', 'Total'].concat(refs.map(gadhRefName))]).concat(D.jours.map(j => [rpFr(j.iso), j.total].concat(refs.map(rk => j.refs[rk] || '')))).concat([['TOTAL', D.total].concat(D.parRef.map(x => x[1]))]);
  rpExcel(rpNomFichier('gadh', 'Statistiques', debut, fin), [
    {nom:'Synthèse', lignes:syn, larg:[34, 14, 10], fusions:[[0, 0, 0, 2], [1, 0, 1, 2]]},
    {nom:'Par jour', lignes:jours, larg:[12, 10].concat(refs.map(() => 18))}]);
};
window.rpGadhJourPdf = function(iso){
  const r = cmdRetourGadhParRefDuJour(iso), refs = gadhRefsTriees(r), total = refs.reduce((s, x) => s + x[1], 0), P = rpGadhPersonnel(iso);
  const corps = `<div class="kpis">${rpKpi('Pièces retournées', rpN(total) + ' pcs')}${rpKpi('Références', refs.length)}${rpKpi('Personnel présent', P.present + ' / ' + P.total)}${rpKpi('Absents', P.absents.length, P.absents.length ? 'mauvais' : '')}${rpKpi('Retards', P.retards.length, P.retards.length ? 'mauvais' : '')}</div>
    <div class="deux"><div><h2>Pièces retournées par référence</h2>
      <table><thead><tr><th>Référence</th><th class="n">Pièces</th><th class="n">Part</th></tr></thead><tbody>
      ${refs.map(([rk, q]) => `<tr><td>${esc(gadhRefName(rk))}</td><td class="n">${rpN(q)}</td><td class="n">${total ? Math.round(q / total * 100) + ' %' : ''}</td></tr>`).join('') || '<tr><td colspan="3">Aucune pièce retournée ce jour-là</td></tr>'}
      <tr class="tot"><td>Total</td><td class="n">${rpN(total)}</td><td class="n">${total ? '100 %' : ''}</td></tr></tbody></table></div>
    <div><h2>Personnel du jour</h2>
      <table><thead><tr><th>Situation</th><th>Personnes</th></tr></thead><tbody>
      <tr><td>Absents</td><td>${P.absents.map(esc).join('<br>') || '—'}</td></tr><tr><td>En retard</td><td>${P.retards.map(esc).join('<br>') || '—'}</td></tr></tbody></table></div></div>`;
  rpPdf('gadh', 'Fiche du jour', rpFr(iso), corps, rpNomFichier('gadh', 'Jour', iso, iso));
};
window.rpGadhJourExcel = function(iso){
  const r = cmdRetourGadhParRefDuJour(iso), refs = gadhRefsTriees(r), total = refs.reduce((s, x) => s + x[1], 0), P = rpGadhPersonnel(iso), T = rpEnteteExcel('gadh', 'Fiche du jour', rpFr(iso));
  const l = T.concat([['Référence', 'Pièces retournées', 'Part (%)']]).concat(refs.map(([rk, q]) => [gadhRefName(rk), q, total ? Math.round(q / total * 1000) / 10 : 0])).concat([['TOTAL', total, total ? 100 : ''], [],
    ['Personnel', 'Présents', P.present + ' / ' + P.total], ['Absents', P.absents.join(', ') || '—'], ['En retard', P.retards.join(', ') || '—']]);
  rpExcel(rpNomFichier('gadh', 'Jour', iso, iso), [{nom:'Jour ' + rpFr(iso).replace(/\//g, '-'), lignes:l, larg:[34, 18, 12], fusions:[[0, 0, 0, 2], [1, 0, 1, 2]]}]);
};

// Barre de boutons commune (à placer en tête d'écran).
function rpBoutons(excel, pdf, extra){
  return `<div class="card no-print" style="padding:10px 12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
    <span style="font-size:12.5px;color:var(--ink-soft);flex:1 1 140px;">Fiche de cet écran :</span>
    <button class="btn btn-primary" style="padding:8px 14px;" onclick="${excel}">${ICONS.export} Excel</button>
    <button class="btn btn-primary" style="padding:8px 14px;" onclick="${pdf}">${ICONS.export} PDF</button>${extra || ''}</div>`;
}
