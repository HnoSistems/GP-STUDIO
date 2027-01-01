#!/usr/bin/env node
'use strict';

/* Verifica la fuente del manual V2, su render HTML y el PDF. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '..');

const manual = JSON.parse(fs.readFileSync(path.join(root, 'json', 'manual_v2.json'), 'utf8'));
assert.strictEqual(manual.title, 'GP5-STUDIO V2');
assert.strictEqual(manual.brand, 'HNO SISTEMS');
assert(/HNO SISTEMS/.test(manual.copyright), 'el copyright debe nombrar a HNO SISTEMS');
assert.strictEqual(manual.sections.length, 13, 'el manual V2 debe tener 13 secciones');
const allowed = new Set(['p', 'h3', 'ul', 'ol', 'table', 'note']);
for (const section of manual.sections) {
  for (const block of section.blocks) assert(allowed.has(block.type), `tipo de bloque no soportado: ${block.type}`);
}

const { renderManualHtml } = require(path.join(__dirname, 'manual_render.cjs'));
const html = renderManualHtml(manual);
assert(html.includes('HNO SISTEMS'), 'la modal debe mostrar la marca');
assert(html.includes('GP5-STUDIO V2'), 'la modal debe mostrar el título principal');
assert(html.includes('Constructor SysEx'), 'la modal debe explicar el constructor');
assert(html.includes('SysEx 11 43'), 'la modal debe explicar la selección SysEx');
assert(html.includes('Program Change'), 'la modal debe explicar Program Change');
assert(html.includes('Riesgo del método SysEx'), 'la modal debe mostrar el aviso de riesgo');
assert.strictEqual((html.match(/class="help-section"/g) || []).length, manual.sections.length);
assert.strictEqual((html.match(/class="help-table"/g) || []).length, 11);
const ids = [...html.matchAll(/id="help-([^"]+)"/g)].map((m) => m[1]);
assert.strictEqual(new Set(ids).size, ids.length, 'los IDs del manual deben ser únicos');
for (const id of ids) assert(html.includes(`href="#help-${id}"`), `falta el enlace de contenido a ${id}`);

const pdfPath = path.join(root, 'pdf', 'GP5-STUDIO_V2_Manual_HNO_SISTEMS.pdf');
assert(fs.existsSync(pdfPath), 'falta el PDF del manual');
const pdf = fs.readFileSync(pdfPath);
assert(pdf.length > 10000, 'el PDF está vacío o incompleto');
assert.strictEqual(pdf.subarray(0, 5).toString('ascii'), '%PDF-', 'el archivo no es un PDF válido');
console.log(`Manual V2 OK: ${manual.sections.length} secciones, ${ids.length} anclas, PDF ${pdf.length} bytes.`);
