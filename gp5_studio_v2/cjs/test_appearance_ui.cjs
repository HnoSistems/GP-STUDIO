#!/usr/bin/env node
'use strict';

/* Prueba DOM simulada de fondo y colores de texto de la V2. */
const path = require('path');
const assert = require('assert');

require(path.join(__dirname, '..', 'js', 'theme.js'));

const listeners = new Map();
function classList() {
  const set = new Set();
  return {
    add: (c) => set.add(c),
    remove: (c) => set.delete(c),
    contains: (c) => set.has(c),
  };
}
function fakeEl(id) {
  return {
    id,
    value: '',
    checked: false,
    hidden: false,
    disabled: false,
    textContent: '',
    style: {},
    dataset: {},
    files: [],
    attrs: {},
    classList: classList(),
    addEventListener(type, fn) {
      if (!listeners.has(id)) listeners.set(id, {});
      listeners.get(id)[type] = fn;
    },
    setAttribute(name, value) { this.attrs[name] = value; },
    focus() {},
  };
}

const ids = [
  'bgModal', 'bgBtn', 'bgMode', 'bgColorGroup', 'bgUrlGroup', 'bgImageGroup',
  'bgUrl', 'bgFile', 'bgFileInfo', 'bgError', 'bgApply', 'bgReset', 'bgClose', 'bgCloseX',
  'ttlOn', 'ttlGroup', 'subOn', 'subGroup', 'fldOn', 'fldGroup',
];
for (const prefix of ['bg', 'ttl', 'sub', 'fld']) {
  for (const suffix of ['Color', 'Hex', 'C', 'M', 'Y', 'K']) ids.push(prefix + suffix);
}
const els = {};
for (const id of ids) {
  els[id] = fakeEl(id);
  if (['bgMode', 'C', 'M', 'Y', 'K'].some((suffix) => id.endsWith(suffix))) els[id].value = '0';
}
els.bgMode.value = 'official';
els.bgModal.hidden = true;

const rootProps = new Map();
const rootStyle = {
  setProperty(name, value) { rootProps.set(name, value); },
  removeProperty(name) { rootProps.delete(name); },
};
const rootEl = { style: rootStyle, classList: classList() };
const bodyEl = { classList: classList() };
const docListeners = { keydown: [] };
const storage = new Map();

globalThis.location = { href: 'http://127.0.0.1:8766/' };
globalThis.getComputedStyle = () => ({
  getPropertyValue(name) {
    if (name === '--bg') return '#080b0f';
    if (name === '--text') return '#e7eef7';
    if (name === '--muted') return '#8da0b7';
    return '';
  },
});
globalThis.localStorage = {
  getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); },
};
globalThis.document = {
  readyState: 'complete',
  documentElement: rootEl,
  body: bodyEl,
  activeElement: null,
  getElementById(id) { return els[id] || null; },
  addEventListener(type, fn) { if (type === 'keydown') docListeners.keydown.push(fn); },
};

require(path.join(__dirname, '..', 'js', 'appearance.js'));

function fire(id, type) {
  const fn = listeners.get(id) && listeners.get(id)[type];
  if (!fn) throw new Error(`sin listener ${type} en ${id}`);
  fn({ target: els[id], key: '' });
}

assert.strictEqual(els.bgModal.hidden, true, 'el modal inicia cerrado');
assert.strictEqual(bodyEl.classList.contains('custom-bg'), false, 'sin fondo personalizado');

fire('bgBtn', 'click');
assert.strictEqual(els.bgModal.hidden, false, 'Fondo abre el modal');
assert.strictEqual(els.bgMode.value, 'official', 'modo oficial inicial');

// Fondo por color.
els.bgMode.value = 'color';
fire('bgMode', 'change');
assert.strictEqual(els.bgColorGroup.hidden, false, 'grupo de color visible');
els.bgHex.value = '#ff0000';
fire('bgHex', 'input');
fire('bgApply', 'click');
let saved = JSON.parse(storage.get('gp5_studio_appearance'));
assert.strictEqual(saved.background.mode, 'color');
assert.strictEqual(saved.background.color, '#ff0000');
assert.strictEqual(bodyEl.classList.contains('custom-bg'), true, 'fondo aplicado al body');
assert.strictEqual(rootProps.get('--custom-bg-color'), '#ff0000');
assert.strictEqual(rootProps.get('--custom-bg-image'), 'none');
assert.strictEqual(els.bgModal.hidden, true, 'Aplicar cierra');

// Títulos personalizados.
fire('bgBtn', 'click');
assert.strictEqual(els.bgHex.value, '#FF0000', 'el color de fondo guardado se recarga');
els.ttlOn.checked = true;
fire('ttlOn', 'change');
assert.strictEqual(els.ttlGroup.hidden, false, 'grupo de títulos visible');
els.ttlHex.value = '#ffffff';
fire('ttlHex', 'input');
fire('bgApply', 'click');
saved = JSON.parse(storage.get('gp5_studio_appearance'));
assert.strictEqual(saved.text.title.enabled, true);
assert.strictEqual(saved.text.title.color, '#ffffff');
assert.strictEqual(saved.background.color, '#ff0000', 'el fondo se conserva');
assert.strictEqual(rootEl.classList.contains('custom-title-color'), true, 'clase de títulos');
assert.strictEqual(rootProps.get('--title-color'), '#ffffff');

// URL inválida.
fire('bgBtn', 'click');
els.bgMode.value = 'url';
fire('bgMode', 'change');
els.bgUrl.value = 'javascript:alert(1)';
fire('bgUrl', 'input');
fire('bgApply', 'click');
assert.strictEqual(els.bgModal.hidden, false, 'una URL inválida no cierra');
assert.strictEqual(els.bgError.hidden, false);
assert.strictEqual(els.bgError.textContent, 'URL de imagen no válida.');

// Valores oficiales.
fire('bgReset', 'click');
assert.strictEqual(storage.has('gp5_studio_appearance'), false, 'reset borra la preferencia');
assert.strictEqual(bodyEl.classList.contains('custom-bg'), false, 'reset quita fondo');
assert.strictEqual(rootEl.classList.contains('custom-title-color'), false, 'reset quita títulos');
assert.strictEqual(rootProps.has('--custom-bg-color'), false);
assert.strictEqual(rootProps.has('--title-color'), false);
assert.strictEqual(els.bgModal.hidden, true);

// Escape cierra.
fire('bgBtn', 'click');
for (const fn of docListeners.keydown) fn({ key: 'Escape' });
assert.strictEqual(els.bgModal.hidden, true);
console.log('ALL APPEARANCE UI TESTS PASSED');
