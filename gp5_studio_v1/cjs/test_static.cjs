/* Validación estática del HTML construido y de la app. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');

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
const storeMatch = html.match(/<script id="gp5-store">([\s\S]*?)<\/script>/);
const appMatch = html.match(/<script id="gp5-app">([\s\S]*?)<\/script>/);
const i18nMatch = html.match(/<script id="gp5-i18n">([\s\S]*?)<\/script>/);
const langMatch = html.match(/<script id="gp5-lang-data">([\s\S]*?)<\/script>/);
const themeMatch = html.match(/<script id="gp5-theme">([\s\S]*?)<\/script>/);
const appearanceMatch = html.match(/<script id="gp5-appearance">([\s\S]*?)<\/script>/);
const helpMatch = html.match(/<script id="gp5-help">([\s\S]*?)<\/script>/);
if (!protoMatch || !storeMatch || !appMatch || !i18nMatch || !langMatch || !themeMatch || !appearanceMatch || !helpMatch) fail('faltan scripts inline');
new vm.Script(protoMatch[1], { filename: 'inline-protocol.js' });
new vm.Script(storeMatch[1], { filename: 'inline-store.js' });
new vm.Script(appMatch[1], { filename: 'inline-app.js' });
new vm.Script(i18nMatch[1], { filename: 'inline-i18n.js' });
new vm.Script(langMatch[1], { filename: 'inline-lang-data.js' });
new vm.Script(themeMatch[1], { filename: 'inline-theme.js' });
new vm.Script(appearanceMatch[1], { filename: 'inline-appearance.js' });
new vm.Script(helpMatch[1], { filename: 'inline-help.js' });
for (const id of ['btnConnect', 'presetList', 'log', 'edSlot', 'edName', 'edPatchSelect',
  'edFootswitches', 'edScenes', 'edChain', 'edSync', 'edLive', 'edExport', 'edImport', 'tab-editor', 'langSelect', 'colorBtn', 'colorModal', 'colorApply', 'colorReset', 'bgBtn', 'bgModal', 'bgMode', 'bgApply', 'bgReset',
  'helpBtn', 'helpMenu', 'helpOpen', 'helpDownload', 'helpModal', 'helpBody', 'helpCloseX', 'helpClose', 'helpDownloadModal', 'helpTitle']) {
  if (!ids.has(id)) fail(`falta el id ${id}`);
}
if (!/btnReadNames/.test(html) || !/btnReadPatch/.test(html)) fail('faltan botones de lectura');
if (/id="selMethod"|id="chkRisk"|id="sysexRisk"/.test(html)) fail('V1 todavía muestra el método SysEx de selección');
if (/selectedMethod|riskAcknowledged|selectPresetFrame|selMethod|chkRisk|sysexRisk/.test(app)) fail('app.js todavía enlaza el método SysEx de selección');
if (!/selectPresetCCFrame/.test(app)) fail('app.js no envía la selección por CC#0');
if (/Program Change/.test(app)) fail('app.js todavía anuncia Program Change como método de selección');
if (/id="btnBuild"|id="btnSendBuilt"|id="btnSendRaw"|id="rawFrame"|id="buildPayload"/.test(html)) fail('V1 todavía incluye el constructor SysEx');
if (/updateBuildPreview|sendBuiltFrame|sendRawFrame|parseByteField/.test(app)) fail('app.js todavía incluye el constructor SysEx');
if (!html.includes('1. Presentación y alcance') || !html.includes('12. Créditos y avisos')) fail('el manual no está incrustado en la Ayuda');
if (!/href="pdf\/GP5-STUDIO_V1_Manual_HNO_SISTEMS\.pdf"/.test(html)) fail('falta el enlace de descarga del manual');
console.log('OK static: ids usados =', used.size, '| ids HTML =', ids.size, '| fx map =', Object.keys(fx).length);
console.log('OK inline scripts (i18n, lang data, protocol, store, app, theme, appearance, help) compile and are well-formed.');
