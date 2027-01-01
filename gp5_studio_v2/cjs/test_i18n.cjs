#!/usr/bin/env node
'use strict';

/* Verifica que los 8 diccionarios no españoles cubran las 244 claves y conserven
 * todos los placeholders {x}. No comprueba la calidad de la traducción. */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const source = JSON.parse(fs.readFileSync(path.join(root, 'json', 'messages_source.json'), 'utf8'));

require(path.join(root, 'js', 'i18n.js'));
for (const file of ['en.js', 'pt-BR.js', 'fr.js', 'de.js', 'it.js', 'ja.js', 'ko.js', 'zh-Hans.js']) {
  require(path.join(root, 'js', 'lang', file));
}

const required = ['en', 'pt-BR', 'fr', 'de', 'it', 'ja', 'ko', 'zh-Hans'];
const data = globalThis.GP5_LANG_DATA || {};
const L = globalThis.GP5I18n;
let failed = false;

if (!L || L.LANGS.length !== 9) {
  console.error('ERROR: GP5I18n.LANGS debe tener 9 idiomas (español + 8).');
  failed = true;
}

function placeholders(text) {
  return [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}
function fail(message) { console.error('ERROR:', message); failed = true; }

for (const code of required) {
  const dict = data[code];
  if (!dict) { fail(`falta el diccionario ${code}`); continue; }
  const keys = Object.keys(dict);
  const missing = source.filter((key) => !(key in dict));
  const extra = keys.filter((key) => !source.includes(key));
  if (missing.length || extra.length) {
    fail(`${code}: missing=${missing.length}, extra=${extra.length}`);
    for (const key of missing) console.error('  missing:', key);
    for (const key of extra) console.error('  extra:', key);
  }
  for (const key of source) {
    if (!(key in dict)) continue;
    const value = dict[key];
    if (typeof value !== 'string' || !value.trim()) fail(`${code}: valor vacío para ${key}`);
    const a = placeholders(key);
    const b = placeholders(value);
    if (a.length !== b.length || a.some((v, i) => v !== b[i])) {
      fail(`${code}: placeholders distintos para "${key}" -> ${JSON.stringify(value)}`);
    }
    if (/\bundefined\b|\bnull\b/.test(value)) fail(`${code}: valor sospechoso para ${key}`);
  }
  console.log(`OK ${code}: ${keys.length} claves`);
}

if (L && L.normalize('pt-br') !== 'pt-BR') fail('normalize pt-br');
if (L && L.normalize('zh-CN') !== 'zh-Hans') fail('normalize zh-CN');
if (L && L.normalize('ja-JP') !== 'ja') fail('normalize ja-JP');

if (failed) process.exit(1);
console.log(`ALL I18N TESTS PASSED (${source.length} claves x ${required.length} idiomas)`);
