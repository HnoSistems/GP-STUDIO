/* Validación estática del HTML construido y de la app. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function fail(msg) { console.error('FAIL:', msg); process.exit(1); }
if (html.includes('/*__')) fail('quedan marcadores sin reemplazar');
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
const used = new Set([...app.matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]));
for (const id of used) if (!ids.has(id)) fail(`app.js usa un id inexistente: ${id}`);
const fxMatch = html.match(/<script id="fx-map" type="application\/json">([\s\S]*?)<\/script>/);
if (!fxMatch) fail('no se encontró el script fx-map');
const fx = JSON.parse(fxMatch[1]);
if (Object.keys(fx).length !== 209) fail('mapa de efectos inesperado');
const protoMatch = html.match(/<script id="gp5-protocol">([\s\S]*?)<\/script>/);
const appMatch = html.match(/<script id="gp5-app">([\s\S]*?)<\/script>/);
if (!protoMatch || !appMatch) fail('faltan scripts inline');
new vm.Script(protoMatch[1], { filename: 'inline-protocol.js' });
new vm.Script(appMatch[1], { filename: 'inline-app.js' });
if (!ids.has('btnConnect') || !ids.has('presetList') || !ids.has('log')) fail('faltan ids clave');
if (!/btnReadNames/.test(html) || !/btnReadPatch/.test(html)) fail('faltan botones de lectura');
console.log('OK static: ids usados =', used.size, '| ids HTML =', ids.size, '| fx map =', Object.keys(fx).length);
console.log('OK inline scripts compile and are well-formed.');
