#!/usr/bin/env node
// Empreintes des fichiers de l'application dans sw.js (FICHIERS) : à chaque nouvelle version, le service
// worker ne télécharge que les fichiers dont l'empreinte a changé (audit du 15/12/2026).
//   node outils/version-fichiers.js            met à jour les empreintes (et ajoute les fichiers nouvellement
//                                              chargés par index.html, suivi-commandes.html, mgt-crm-app.html)
//   node outils/version-fichiers.js --version  idem + version suivante (groupe-vNNN)
//   node outils/version-fichiers.js --verifier ne modifie rien ; code 1 si une empreinte est fausse
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const RACINE = path.join(__dirname, '..');
const empreinte = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
function lireListe(sw){
  const m = /const FICHIERS = \{([\s\S]*?)\n\};/.exec(sw); if(!m) throw new Error('FICHIERS introuvable dans sw.js');
  const out = {}; m[1].replace(/'(\.\/[^']*)':\s*'([0-9a-f]*)'/g, (x, f, h) => { out[f] = h; }); return out;
}
function references(racine){
  const out = new Set();
  ['index.html', 'suivi-commandes.html', 'mgt-crm-app.html'].forEach(h => {
    const t = fs.readFileSync(path.join(racine, h), 'utf8');
    t.replace(/<script[^>]*\ssrc="(\.\/[^"?#]+)"/g, (x, f) => out.add(f)).replace(/<link[^>]*\shref="(\.\/[^"?#]+\.css)"/g, (x, f) => out.add(f));
    const m = /window\.GTM_MODULES = \[([^\]]*)\]/.exec(t); if(m) m[1].replace(/'([^']+)'/g, (x, f) => out.add('./' + f));   // modules chargés en arrière-plan
  });
  return [...out].filter(f => fs.existsSync(path.join(racine, f)));
}
function calculer(racine, liste){
  const r = {};
  Object.keys(liste).forEach(f => { const fichier = f === './' ? 'index.html' : f.slice(2); if(fs.existsSync(path.join(racine, fichier))) r[f] = empreinte(fs.readFileSync(path.join(racine, fichier))); });
  return r;
}
function ecrire(sw, fichiers, version){
  const bloc = Object.keys(fichiers).map(f => `  '${f}': '${fichiers[f]}'`).join(',\n');
  let s = sw.replace(/const FICHIERS = \{[\s\S]*?\n\};/, `const FICHIERS = {\n${bloc}\n};`);
  if(version) s = s.replace(/const CACHE_NAME = 'groupe-v(\d+)';/, (x, n) => `const CACHE_NAME = 'groupe-v${+n + 1}';`);
  return s;
}
function verifier(racine){
  const sw = fs.readFileSync(path.join(racine, 'sw.js'), 'utf8'), liste = lireListe(sw), vrai = calculer(racine, liste), erreurs = [];
  Object.keys(liste).forEach(f => { if(!vrai[f]) erreurs.push(f + ' : fichier absent'); else if(vrai[f] !== liste[f]) erreurs.push(f + ' : empreinte périmée'); });
  references(racine).forEach(f => { if(liste[f] === undefined) erreurs.push(f + ' : chargé par une page mais absent de sw.js'); });
  return erreurs;
}
// Pour tests/perf/mesures-audit.js : publication simulée d'une version où un seul fichier a changé.
function transformerMesure(racine, fichierModifie){
  const ajout = Buffer.from('\n// modifié pour la mesure\n');
  return (p, corps) => {
    if(p === fichierModifie) return Buffer.concat([corps, ajout]);
    if(p === '/sw.js'){
      const liste = lireListe(String(corps)), cle = '.' + fichierModifie;
      liste[cle] = empreinte(Buffer.concat([fs.readFileSync(path.join(racine, fichierModifie.slice(1))), ajout]));
      return Buffer.from(ecrire(String(corps), liste).replace(/groupe-v\d+/, 'groupe-vMESURE'));
    }
    return corps;
  };
}
module.exports = {verifier, transformerMesure, empreinte};
if(require.main === module){
  const arg = process.argv[2] || '';
  if(arg === '--verifier'){ const e = verifier(RACINE); if(e.length){ console.log(e.join('\n')); process.exit(1); } console.log('Empreintes de sw.js à jour.'); process.exit(0); }
  const sw = fs.readFileSync(path.join(RACINE, 'sw.js'), 'utf8'), liste = lireListe(sw);
  references(RACINE).forEach(f => { if(liste[f] === undefined){ liste[f] = ''; console.log('Ajouté : ' + f); } });
  const s = ecrire(sw, calculer(RACINE, liste), arg === '--version');
  fs.writeFileSync(path.join(RACINE, 'sw.js'), s);
  console.log((/const CACHE_NAME = '([^']+)'/.exec(s) || [])[1] + ' : ' + Object.keys(liste).length + ' fichiers');
}
