#!/usr/bin/env node
'use strict';

/* Pruebas de las funciones de color del selector de acento (sin DOM). */
const path = require('path');
require(path.join(__dirname, '..', 'js', 'theme.js'));
const T = globalThis.GP5Theme;

function assert(cond, message) {
  if (!cond) throw new Error(message);
}
function near(a, b, tolerance = 0.01) {
  return Math.abs(a - b) <= tolerance;
}

assert(T, 'GP5Theme no expuesto');
assert(T.parseHex('39d5c0').r === 57 && T.parseHex('#39D5C0').g === 213, 'parseHex 6');
assert(T.parseHex('#abc').b === 0xCC, 'parseHex 3');
assert(T.parseHex('nope') === null, 'parseHex inválido');
assert(T.rgbToHex(T.parseHex('#39d5c0')) === '#39d5c0', 'rgbToHex');
const white = T.cmykToRgb(0, 0, 0, 0);
assert(white.r === 255 && white.g === 255 && white.b === 255, 'CMYK blanco');
const black = T.cmykToRgb(0, 0, 0, 100);
assert(black.r === 0 && black.g === 0 && black.b === 0, 'CMYK negro');
const cmyk = T.rgbToCmyk({ r: 255, g: 0, b: 0 });
assert(near(cmyk.c, 0) && near(cmyk.m, 100) && near(cmyk.y, 100) && near(cmyk.k, 0), 'RGB→CMYK rojo');
const back = T.cmykToRgb(cmyk.c, cmyk.m, cmyk.y, cmyk.k);
assert(near(back.r, 255) && near(back.g, 0) && near(back.b, 0), 'ida y vuelta rojo');
assert(T.contrastOn({ r: 255, g: 255, b: 255 }, '#000', '#fff') === '#000', 'contraste sobre blanco');
assert(T.contrastOn({ r: 0, g: 0, b: 0 }, '#000', '#fff') === '#fff', 'contraste sobre negro');
const mixed = T.mix({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }, 0.5);
assert(near(mixed.r, 127.5) && near(mixed.g, 127.5) && near(mixed.b, 127.5), 'mix');
console.log('ALL THEME COLOR TESTS PASSED');
