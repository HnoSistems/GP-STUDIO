/* Pruebas offline del protocolo (sin GP-5). */
const fs = require('fs');
const path = require('path');
const root = __dirname;
require(path.join(root, 'protocol.js'));
const P = globalThis.GP5Proto;
const map = JSON.parse(fs.readFileSync(path.join(root, 'fx_map.json'), 'utf8'));

function hex(s) { return s.replace(/\s+/g, '').toUpperCase(); }
function assert(cond, msg) { if (!cond) throw new Error('FAIL: ' + msg); }

// Frames published by rvalladares (GP-5 module ON/OFF).
const moduleFrames = {
  'NR ON': 'f0010c00010000000a0101040900000000000000000001000000000000f7',
  'NR OFF': 'f0000a00010000000a0101040900000000000000000000000000000000f7',
  'PRE ON': 'f0000f00010000000a0101040900010000000000000001000000000000f7',
  'PRE OFF': 'f0010900010000000a0101040900010000000000000000000000000000f7',
  'DST ON': 'f0030a00010000000a0101040900020000000000000001000000000000f7',
  'DST OFF': 'f0020c00010000000a0101040900020000000000000000000000000000f7',
  'NS ON': 'f0090700010000000a0101040900090000000000000001000000000000f7',
  'NS OFF': 'f0080100010000000a0101040900090000000000000000000000000000f7',
  'AMP ON': 'f0020900010000000a0101040900030000000000000001000000000000f7',
  'AMP OFF': 'f0030f00010000000a0101040900030000000000000000000000000000f7',
  'CAB ON': 'f0050000010000000a0101040900040000000000000001000000000000f7',
  'CAB OFF': 'f0040600010000000a0101040900040000000000000000000000000000f7',
  'EQ ON': 'f0040300010000000a0101040900050000000000000001000000000000f7',
  'EQ OFF': 'f0050500010000000a0101040900050000000000000000000000000000f7',
  'MOD ON': 'f0070600010000000a0101040900060000000000000001000000000000f7',
  'MOD OFF': 'f0060000010000000a0101040900060000000000000000000000000000f7',
  'DLY ON': 'f0060500010000000a0101040900070000000000000001000000000000f7',
  'DLY OFF': 'f0070300010000000a0101040900070000000000000000000000000000f7',
  'RVB ON': 'f0080400010000000a0101040900080000000000000001000000000000f7',
  'RVB OFF': 'f0090200010000000a0101040900080000000000000000000000000000f7',
};
const modIndex = { NR: 0, PRE: 1, DST: 2, AMP: 3, CAB: 4, EQ: 5, MOD: 6, DLY: 7, RVB: 8, NS: 9 };
for (const [label, expected] of Object.entries(moduleFrames)) {
  const [name, state] = label.split(' ');
  const actual = P.toHex(P.moduleFrame(modIndex[name], state === 'ON'));
  assert(hex(actual) === hex(expected), `moduleFrame ${label}\n  got ${actual}\n  exp ${expected}`);
}
console.log('OK module frames (20/20)');

// Published select-preset frames.
const presetFrames = {
  0: 'f0060c000100000006010104030000000000000000f7',
  1: 'f0070a000100000006010104030001000000000000f7',
  65: 'f00e01000100000006010104030401000000000000f7',
  99: 'f00003000100000006010104030603000000000000f7',
};
for (const [slot, expected] of Object.entries(presetFrames)) {
  const actual = P.toHex(P.selectPresetFrame(Number(slot)));
  assert(hex(actual) === hex(expected), `selectPresetFrame ${slot}\n  got ${actual}\n  exp ${expected}`);
}
console.log('OK select-preset frames (4/4)');

// Request frames observed on the real GP-5.
assert(hex(P.toHex(P.buildRequest(0x40))) === hex('F0 00 0E 00 01 00 00 00 02 01 02 04 00 F7'), 'request 0x40');
assert(hex(P.toHex(P.buildRequest(0x41))) === hex('F0 00 09 00 01 00 00 00 02 01 02 04 01 F7'), 'request 0x41');
console.log('OK request frames');

// Decode frame + CRC.
const d = P.decodeFrame(P.moduleFrame(0, true));
assert(d && d.crcOk && d.cls === 1 && d.index === 0 && d.length === 10, 'decodeFrame header');
assert(d.payloadHex === '11 49 00 00 00 00 01 00 00 00', 'decodeFrame payload');
console.log('OK decodeFrame');

// Names bank reconstructed from the capture of the real GP-5.
const namesFrames = fs.readFileSync(path.join(root, '..', 'gp5_tools', 'captures', 'gp5_names_frames.txt'), 'utf8')
  .split(/\r?\n/).filter(Boolean).map((line) => P.parseHex(line));
const namesResult = P.reassemble(namesFrames);
const namesBlob = P.largestBlob(namesResult);
const names = P.parseNamesBlob(namesBlob);
assert(names.length === 100, '100 names');
assert(names[0].slot === 0 && names[0].name === 'GreatPedal', 'name 0');
assert(names[99].slot === 99 && names[99].name === 'SOLARES', 'name 99');
console.log('OK names bank:', names.length, 'names, frames:', namesFrames.length);

// Active patch body captured from the real GP-5.
const body = new Uint8Array(fs.readFileSync(path.join(root, '..', 'gp5_tools', 'captures', 'gp5_active_body_466.bin')));
assert(body.length === 466, 'body length');
const patch = P.parsePatchBody(body, map);
const titles = patch.models.map(m => `${m.module}:${m.title}`);
const expectedTitles = [
  'NR:AI Gate', 'PRE:Comparoma 4', 'DST:Green Drive', 'AMP:Ampage Classic', 'CAB:Ampage 4x10',
  'EQ:Bass EQ 2', 'MOD:Aozora Chorus', 'DLY:Pure Eko', 'RVB:Studio', 'N→S:Tone Catch 60',
];
assert(JSON.stringify(titles) === JSON.stringify(expectedTitles), 'model titles: ' + JSON.stringify(titles));
assert(JSON.stringify(patch.order) === JSON.stringify([0, 1, 2, 9, 3, 4, 5, 6, 7, 8]), 'chain order');
assert(patch.settings.volume === 50 && patch.settings.bpm === 120, 'settings');
assert(patch.bypassMask === 0x23A, 'bypass mask');
assert(patch.footswitches && patch.footswitches.fs1 === 7 && patch.footswitches.fs2 === 7, 'footswitches');
assert(patch.params && patch.params.length === 80, 'params');
console.log('OK active patch:', titles.join(' → '));

// Patch response blob: selector echo 12 41 + 466-byte body.
const blob = new Uint8Array([0x12, 0x41, ...body]);
assert(P.patchBodyFromBlob(blob).length === 466, 'patchBodyFromBlob');
console.log('ALL PROTOCOL TESTS PASSED');
