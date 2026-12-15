'use strict';
const fs = require('fs'), path = require('path'); const {chromium} = require('playwright');
const T = path.join(__dirname, '..'); const serveurTest = require(path.join(T, 'serveur.js'));
const SDK = path.join(T, 'node_modules', 'firebase');
(async () => {
  const garder = new Set((process.env.GARDER || '').split(',').filter(Boolean));
  const tf = process.env.SANS ? (pth, c) => pth === '/index.html' ? Buffer.from(String(c).replace(/<script src="\.\/([a-z0-9-]+\.js)"><\/script>\n?/g, (m, f) => (process.env.SANS === 'css' || garder.has(f)) ? m : '').replace(process.env.SANS === 'css' ? /<link rel="stylesheet" href="\.\/[a-z-]+\.css">/g : /^$/, '')) : c : null;
  const srv = serveurTest.demarrer(8821, {gzip:true, cache:'max-age=600', etag:true, transformer:tf}); const b = await chromium.launch();
  const ctx = await b.newContext({viewport:{width:412, height:900}, isMobile:true});
  await ctx.route(u => { const s = String(u); return !(s.startsWith('http://localhost') || s.startsWith('http://127.0.0.1')); }, rt => {
    const m = /firebasejs\/[\d.]+\/(firebase-[a-z-]+-compat\.js)$/.exec(rt.request().url());
    if(m) return rt.fulfill({contentType:'application/javascript', body:fs.readFileSync(path.join(SDK, m[1]), 'utf8')}); return rt.abort(); });
  const p = await ctx.newPage(); await p.goto('http://localhost:8821/index.html'); await p.waitForSelector('#login-user'); await p.waitForTimeout(15000); await p.close();
  for(let k = 0; k < 2; k++){
    const q = await ctx.newPage(), cdp = await ctx.newCDPSession(q); await cdp.send('Emulation.setCPUThrottlingRate', {rate:4});
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {interval:200}); await cdp.send('Profiler.start');
    const t = Date.now(); await q.goto('http://localhost:8821/index.html'); await q.waitForSelector('#login-user'); const dt = Date.now() - t;
    const {profile} = await cdp.send('Profiler.stop'); const tot = {}, byId = {}; profile.nodes.forEach(n => byId[n.id] = n);
    profile.samples.forEach((id, i) => { const cf = byId[id].callFrame, f = (cf.url || '').split('/').slice(-2).join('/') || cf.functionName; tot[f] = (tot[f] || 0) + (profile.timeDeltas[i] || 0); });
    console.log('écran de connexion', dt, 'ms\n' + Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => Math.round(v / 1000) + ' ms  ' + k).join('\n'));
    await q.close();
  }
  await b.close(); srv.close();
})();
