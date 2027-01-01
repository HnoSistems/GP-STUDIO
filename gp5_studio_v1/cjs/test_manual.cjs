#!/usr/bin/env node
'use strict';

/* Verifica la fuente del manual, su render HTML y el PDF de la V1. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '..');

const manual = JSON.parse(fs.readFileSync(path.join(root, 'json', 'manual_v1.json'), 'utf8'));
assert.strictEqual(manual.title, 'GP5-STUDIO V1');
assert.strictEqual(manual.brand, 'HNO SISTEMS');
assert(/HNO SISTEMS/.test(manual.copyright), 'el copyright debe nombrar a HNO SISTEMS');
assert(manual.sections.length >= 10, 'el manual debe cubrir el sistema');

const { renderManualHtml } = require(path.join(__dirname, 'manual_render.cjs'));
const html = renderManualHtml(manual);
assert(html.includes('HNO SISTEMS'), 'la modal debe mostrar la marca');
assert(html.includes('GP5-STUDIO V1'), 'la modal debe mostrar el título principal');
assert(html.includes('Control Change CC#0'), 'la modal debe explicar la selección actual');
assert(html.includes('constructor de tramas'), 'la modal debe documentar lo que no incluye');
assert.strictEqual((html.match(/class="help-section"/g) || []).length, manual.sections.length);
assert.strictEqual((html.match(/class="help-table"/g) || []).length, 9);
const ids = [...html.matchAll(/id="help-([^"]+)"/g)].map((m) => m[1]);
assert.strictEqual(new Set(ids).size, ids.length, 'los IDs del manual deben ser únicos');
for (const id of ids) assert(html.includes(`href="#help-${id}"`), `falta el enlace de contenido a ${id}`);

const pdfPath = path.join(root, 'pdf', 'GP5-STUDIO_V1_Manual_HNO_SISTEMS.pdf');
assert(fs.existsSync(pdfPath), 'falta el PDF del manual');
const pdf = fs.readFileSync(pdfPath);
assert(pdf.length > 10000, 'el PDF está vacío o incompleto');
assert.strictEqual(pdf.subarray(0, 5).toString('ascii'), '%PDF-', 'el archivo no es un PDF válido');
console.log(`Manual OK: ${manual.sections.length} secciones, ${ids.length} anclas, PDF ${pdf.length} bytes.`);
