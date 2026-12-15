#!/usr/bin/env node
// Les empreintes des fichiers dans sw.js (FICHIERS) correspondent aux fichiers du dépôt : sinon une nouvelle
// version ne téléchargerait pas un fichier modifié. Correction : node outils/version-fichiers.js
'use strict';
const e = require(__dirname + '/../outils/version-fichiers.js').verifier(__dirname + '/..');
console.log((e.length ? 'ÉCHEC ' : 'ok   ') + 'empreintes de sw.js à jour' + (e.length ? ' :\n  ' + e.join('\n  ') : ''));
process.exit(e.length ? 1 : 0);
