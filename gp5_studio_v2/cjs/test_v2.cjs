#!/usr/bin/env node
'use strict';

/* Comprueba que la portada de la V2 y sus textos estén en los 9 idiomas. */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const pageKeys = new Set();
for (const m of html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]*)"/g)) pageKeys.add(decode(m[1]));

require('../js/i18n.js');
for (const file of ['en.js', 'pt-BR.js', 'fr.js', 'de.js', 'it.js', 'ja.js', 'ko.js', 'zh-Hans.js']) {
  require(path.join(root, 'js', 'lang', file));
}

const languages = ['en', 'pt-BR', 'fr', 'de', 'it', 'ja', 'ko', 'zh-Hans'];
let failed = false;
function fail(message) { console.error('ERROR:', message); failed = true; }

if (!globalThis.GP5I18n || globalThis.GP5I18n.LANGS.length !== 9) fail('el motor no expone los 9 idiomas');
for (const code of languages) {
  const dict = (globalThis.GP5_LANG_DATA || {})[code];
  if (!dict) { fail('falta diccionario ' + code); continue; }
  const missing = [...pageKeys].filter((key) => !(key in dict));
  if (missing.length) fail(`${code}: faltan ${missing.length} textos de la portada`);
  for (const key of missing) console.error('  missing:', key);
}
console.log(`Interfaz V2: ${pageKeys.size} claves, ${languages.length} idiomas.`);
if (failed) process.exit(1);
console.log('ALL V2 I18N TESTS PASSED');
