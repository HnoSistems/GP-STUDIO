#!/usr/bin/env node
'use strict';

/* Prueba DOM simulada del selector de color de acento de la V1. */
const path = require('path');
const listeners = new Map();

function fakeEl(id) {
  return {
    id,
    value: '',
    hidden: false,
    disabled: false,
    style: {},
    attrs: {},
    addEventListener(type, fn) {
      if (!listeners.has(id)) listeners.set(id, {});
      listeners.get(id)[type] = fn;
    },
    setAttribute(name, value) { this.attrs[name] = value; },
    focus() {},
    querySelector() { return null; },
  };
}

const ids = [
  'colorModal', 'colorBtn', 'colorBtnDot', 'colorPicker', 'colorHex',
  'colorC', 'colorM', 'colorY', 'colorK', 'colorPreview', 'colorError',
  'colorApply', 'colorReset', 'colorCloseX', 'colorClose',
];
const els = {};
for (const id of ids) {
  els[id] = fakeEl(id);
  if (id.startsWith('colorC') || id.startsWith('colorM') || id.startsWith('colorY') || id.startsWith('colorK')) {
    els[id].value = '0';
  }
}
els.colorHex.value = '#39D5C0';
els.colorModal.hidden = true;

const customProps = new Map();
const rootStyle = {
  setProperty(name, value) { customProps.set(name, value); },
  removeProperty(name) { customProps.delete(name); },
};
const documentElement = { style: rootStyle };
const docListeners = { keydown: [] };

globalThis.document = {
  readyState: 'complete',
  documentElement,
  activeElement: null,
  getElementById(id) { return els[id] || null; },
  addEventListener(type, fn) { if (type === 'keydown') docListeners.keydown.push(fn); },
};
globalThis.getComputedStyle = () => ({
  getPropertyValue(name) {
    if (name === '--accent') return customProps.get(name) || '#39d5c0';
    return '';
  },
});
const storage = new Map();
globalThis.localStorage = {
  getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); },
};

require(path.join(__dirname, '..', 'js', 'theme.js'));

function fire(id, type) {
  const fn = listeners.get(id) && listeners.get(id)[type];
  if (!fn) throw new Error(`sin listener ${type} en ${id}`);
  fn({ target: els[id], key: '' });
}
function assert(cond, message) { if (!cond) throw new Error(message); }

assert(els.colorModal.hidden === true, 'el modal debe iniciar oculto');
fire('colorBtn', 'click');
assert(els.colorModal.hidden === false, 'el botón Color debe abrir el modal');
assert(els.colorHex.value === '#39D5C0', 'hex inicial');
assert(els.colorC.value === '73' && els.colorM.value === '0' && els.colorY.value === '10' && els.colorK.value === '16', 'CMYK inicial del oficial');

els.colorHex.value = '#ff0000';
fire('colorHex', 'input');
assert(els.colorApply.disabled === false, 'hex válido debe habilitar Aplicar');
assert(els.colorC.value === '0' && els.colorM.value === '100' && els.colorY.value === '100' && els.colorK.value === '0', 'sincronización CMYK para rojo');
assert(els.colorPreview.style.background === '#ff0000', 'vista previa');
fire('colorApply', 'click');
assert(storage.get('gp5_studio_accent') === '#ff0000', 'persistencia HEX');
assert(customProps.get('--accent') === '#ff0000', 'aplicar HEX');
assert(els.colorBtnDot.style.background === '#ff0000', 'punto del botón');
assert(els.colorModal.hidden === true, 'Aplicar cierra el modal');

fire('colorBtn', 'click');
els.colorHex.value = 'no-es-color';
fire('colorHex', 'input');
assert(els.colorApply.disabled === true, 'hex inválido debe deshabilitar Aplicar');
assert(els.colorError.hidden === false, 'error visible');
els.colorC.value = '20'; els.colorM.value = '30'; els.colorY.value = '40'; els.colorK.value = '10';
fire('colorC', 'input');
assert(els.colorApply.disabled === false, 'CMYK válido debe habilitar Aplicar');
assert(els.colorPreview.style.background === els.colorPicker.value, 'preview y picker sincronizados');

fire('colorReset', 'click');
assert(storage.has('gp5_studio_accent') === false, 'Color oficial borra la persistencia');
assert(customProps.has('--accent') === false, 'Color oficial quita el override');
assert(els.colorBtnDot.style.background === '#39d5c0', 'punto vuelve al oficial');
assert(els.colorModal.hidden === true, 'Color oficial cierra');

fire('colorBtn', 'click');
for (const fn of docListeners.keydown) fn({ key: 'Escape' });
assert(els.colorModal.hidden === true, 'Escape cierra');
console.log('ALL THEME UI TESTS PASSED');
