/* Genera index.html autocontenido a partir de plantilla + recursos. */
const fs = require('fs');
const path = require('path');

const root = __dirname;
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const map = read('fx_map.json').trim();

let html = read('template.html');
html = html.replace('/*__STYLES__*/', () => read('styles.css'));
html = html.replace('/*__FX_MAP__*/', () => map);
html = html.replace('/*__PROTOCOL__*/', () => read('protocol.js'));
html = html.replace('/*__APP__*/', () => read('app.js'));

fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
console.log('index.html written:', fs.statSync(path.join(root, 'index.html')).size, 'bytes');
