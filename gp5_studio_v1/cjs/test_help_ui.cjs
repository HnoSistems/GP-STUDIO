#!/usr/bin/env node
'use strict';

/* Prueba DOM simulada del menú de Ayuda y del manual modal de la V1. */
const path = require('path');
const assert = require('assert');

function classList() {
  const set = new Set();
  return {
    add: (c) => set.add(c),
    remove: (c) => set.delete(c),
    contains: (c) => set.has(c),
  };
}
function makeEl(id, hidden) {
  const listeners = {};
  return {
    id,
    hidden: !!hidden,
    attrs: {},
    classList: classList(),
    scrollTop: 12,
    focused: false,
    addEventListener(type, fn) { listeners[type] = fn; },
    setAttribute(name, value) { this.attrs[name] = value; },
    focus() { this.focused = true; },
    fire(type, extra) {
      const fn = listeners[type];
      if (!fn) throw new Error(`sin listener ${type} en ${id}`);
      fn(Object.assign({ target: this }, extra || {}));
    },
    _listeners: listeners,
  };
}

const els = {};
for (const id of ['helpBtn', 'helpMenu', 'helpOpen', 'helpDownload', 'helpModal', 'helpBody', 'helpCloseX', 'helpClose']) {
  els[id] = makeEl(id, ['helpMenu', 'helpModal'].includes(id));
}
const wrapTargets = new Set([els.helpBtn, els.helpMenu, els.helpOpen, els.helpDownload]);
const wrap = { contains(target) { return wrapTargets.has(target); } };
els.helpBtn.closest = () => wrap;

const body = makeEl('body');
body.classList = classList();
const docListeners = {};
globalThis.document = {
  readyState: 'complete',
  body,
  activeElement: null,
  getElementById(id) { return els[id] || null; },
  addEventListener(type, fn) { docListeners[type] = fn; },
};
function fireDoc(type, extra) {
  const fn = docListeners[type];
  if (!fn) throw new Error(`sin listener document.${type}`);
  fn(Object.assign({ target: null }, extra || {}));
}
function escape() { fireDoc('keydown', { key: 'Escape', preventDefault() {} }); }

require(path.join(__dirname, '..', 'js', 'help.js'));

assert.strictEqual(els.helpMenu.hidden, true, 'el menú inicia cerrado');
assert.strictEqual(els.helpModal.hidden, true, 'el modal inicia cerrado');

els.helpBtn.fire('click');
assert.strictEqual(els.helpMenu.hidden, false, 'Ayuda abre el menú');
assert.strictEqual(els.helpBtn.attrs['aria-expanded'], 'true');

// Clic fuera cierra el menú.
fireDoc('click', { target: { id: 'outside' } });
assert.strictEqual(els.helpMenu.hidden, true, 'clic fuera cierra el menú');

// Descargar PDF no abre el modal y cierra el menú.
els.helpBtn.fire('click');
els.helpDownload.fire('click');
assert.strictEqual(els.helpMenu.hidden, true, 'descargar cierra el menú');
assert.strictEqual(els.helpModal.hidden, true, 'descargar no abre el modal');

// Ver manual abre el modal.
els.helpBtn.fire('click');
els.helpOpen.fire('click');
assert.strictEqual(els.helpMenu.hidden, true, 'Ver manual cierra el menú');
assert.strictEqual(els.helpModal.hidden, false, 'Ver manual abre el modal');
assert.strictEqual(body.classList.contains('help-open'), true, 'bloquea el fondo');
assert.strictEqual(els.helpBody.scrollTop, 0, 'el manual empieza arriba');
assert.strictEqual(els.helpCloseX.focused, true, 'el foco va al cierre');

// Escape cierra el modal.
escape();
assert.strictEqual(els.helpModal.hidden, true, 'Escape cierra el modal');
assert.strictEqual(body.classList.contains('help-open'), false, 'libera el fondo');
assert.strictEqual(els.helpBtn.focused, true, 'devuelve el foco a Ayuda');

// Clic en el fondo del modal.
els.helpBtn.fire('click');
els.helpOpen.fire('click');
els.helpModal.fire('click', { target: els.helpModal });
assert.strictEqual(els.helpModal.hidden, true, 'clic en el fondo cierra');

// Cerrar con el botón Cerrar.
els.helpBtn.fire('click');
els.helpOpen.fire('click');
els.helpClose.fire('click');
assert.strictEqual(els.helpModal.hidden, true, 'Cerrar cierra');

// Escape en el menú.
els.helpBtn.fire('click');
assert.strictEqual(els.helpMenu.hidden, false);
escape();
assert.strictEqual(els.helpMenu.hidden, true, 'Escape cierra el menú');

console.log('ALL HELP UI TESTS PASSED');
