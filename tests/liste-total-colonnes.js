#!/usr/bin/env node
// Liste total (10/12/2026) : une seule page pour l'export, une colonne par commande (lot) à la destination de l'export,
// total par taille et par modèle, seulement les tailles qui ont des pièces. Lancement (dans tests/) : node liste-total-colonnes.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async()=>{const s=serveur.demarrer(8845),b=await chromium.launch(),p=await (await b.newContext({viewport:{width:900,height:1200}})).newPage();const err=[];p.on('pageerror',e=>err.push(e.message));
await p.goto('http://localhost:8845/suivi-commandes.html');await p.waitForFunction(()=>typeof S==='object'&&typeof vExports==='function');
const out=await p.evaluate(()=>{let n=0;const L=(lot,cl,lib,z,q)=>{const id='L'+(n++);S.lines.push({id,lot,year:2026,client:cl,model:modelOf(lib)||lib,lib,size:z,qty:q,cc:0});return id;};
const a=L('PK202611','NEOLYS','PHARMA_HOMME COL V NOIR','M',400),b=L('PK202611','ALLOGA','PHARMA_HOMME COL V NOIR','M',360),c=L('PK202612','NEOLYS','PHARMA_HOMME COL V GRIS','S',54),d=L('PK202612','ALLOGA','PHARMA_HOMME COL V NOIR','XXXL',195),f=L('PK202612','NEOLYS','Gilet femme noir','L',65);
S.lots.PK202611={ready:true};S.lots.PK202612={ready:true};
S.exports=[{id:'X1',n:1,cl:'NEOLYS',d:'2026-12-12',st:'cours',cartons:[{id:'C1',n:1,kg:12,com:'',it:[[a,60,'PK202611','PHARMA_HOMME COL V NOIR','M'],[b,40,'PK202611','PHARMA_HOMME COL V NOIR','M']]},{id:'C2',n:2,kg:12,com:'',it:[[c,54,'PK202612','PHARMA_HOMME COL V GRIS','S'],[d,30,'PK202612','PHARMA_HOMME COL V NOIR','XXXL'],[f,20,'PK202612','Gilet femme noir','L']]}]}];
const e=S.exports[0],col=pkExports.colisExport(e);const g=pkExports.totalExportGrid(e,col,false);document.body.innerHTML=pkExports.totalHtml(e,col,false);
const last=g.rows[g.rows.length-1].cells.map(x=>x.v);return {sizes:g.rows.slice(4,-1).map(x=>x.cells[2].v).join(','),hdr:g.rows[3].cells.map(x=>x.v).join('|'),lots:g.rows[2].cells.map(x=>x.v).join('|'),last:last.join('|'),nrows:g.rows.length};});
const r=[['colonnes : seulement la destination de l\'export (NEOLYS) pour chaque commande, puis Total et Total du modèle',out.hdr==='Model|LIBELLE|Taille|NEOLYS|NEOLYS|Total|Total'],['commandes au-dessus de leurs colonnes',out.lots==='|||PK202611|PK202612||'],['seulement les tailles avec des pièces',out.sizes==='M,XXXL,S,L'],['totaux par colonne',out.last==='TOTAL|||100|104|204|204'],['aucune erreur',!err.length||err.join(' | ')]];
r.forEach(([t,ok])=>console.log((ok===true?'ok   ':'ÉCHEC ')+t));await b.close();s.close();process.exit(r.every(x=>x[1]===true)?0:1)})();
