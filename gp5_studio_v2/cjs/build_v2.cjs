/* Genera la aplicación V2 autocontenida a partir de plantilla + recursos. */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const langDir = path.join(root, 'js', 'lang');
const langFiles = fs.existsSync(langDir)
  ? fs.readdirSync(langDir).filter((f) => /^[a-z][a-z-]*\.js$/i.test(f)).sort()
  : [];
const langData = langFiles.map((f) => read('js/lang/' + f)).join('\n');
const fxMap = read('json/fx_map.json').trim();
const manual = JSON.parse(read('json/manual_v2.json'));
const manualHtml = require('./manual_render.cjs').renderManualHtml(manual);

let html = read('html/template.html');
html = html.replace('/*__STYLES__*/', () => read('css/styles.css'));
html = html.replace('/*__LANG_DATA__*/', () => langData);
html = html.replace('/*__I18N__*/', () => read('js/i18n.js'));
html = html.replace('/*__FX_MAP__*/', () => fxMap);
html = html.replace('/*__PROTOCOL__*/', () => read('js/protocol.js'));
html = html.replace('/*__STORE__*/', () => read('js/store.js'));
html = html.replace('/*__APP__*/', () => read('js/app.js'));
html = html.replace('/*__THEME__*/', () => read('js/theme.js'));
html = html.replace('/*__APPEARANCE__*/', () => read('js/appearance.js'));
html = html.replace('/*__HELP_CONTENT__*/', () => manualHtml);
html = html.replace('/*__HELP__*/', () => read('js/help.js'));

fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
console.log('index.html written:', fs.statSync(path.join(root, 'index.html')).size, 'bytes');
