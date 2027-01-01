/* Pruebas del almacén del editor V1 (escenas y footswitches). */
const path = require('path');
require(path.join(__dirname, '..', 'js', 'store.js'));
const S = globalThis.GP5EditorStore;

function assert(cond, msg) { if (!cond) throw new Error('FAIL: ' + msg); }
function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _dump: () => Object.fromEntries(map),
  };
}

const storage = fakeStorage();
let data = S.load(storage);
assert(data.device === 'GP-5' && data.version === 1, 'default state');
assert(data.footswitches.A === null && data.settings.gapMs === 30, 'default footswitch');

assert(S.setScene(data, 91, 1, { name: '  Clean Lead 123456789  ', mask: 0x23A }), 'setScene');
const scene = S.getScene(data, 91, 1);
assert(scene.name === 'Clean Lead' && scene.mask === 0x23A, 'scene name truncated to 10 and mask kept');
assert(S.getScene(data, 91, 2) === null, 'empty scene');
assert(!S.setScene(data, 91, 9, { name: 'x', mask: 0 }), 'scene index out of range');
assert(!S.setScene(data, 100, 1, { name: 'x', mask: 0 }), 'slot out of range');
assert(S.assignFootswitch(data, 'A', 0) && S.assignFootswitch(data, 'D', 91), 'assign footswitches');
assert(!S.assignFootswitch(data, 'A', 100), 'invalid footswitch slot');
assert(S.assignFootswitch(data, 'B', null) && data.footswitches.B === null, 'unassign footswitch');

assert(S.save(storage, data), 'save');
const loaded = S.load(storage);
assert(loaded.scenes[91][1].name === 'Clean Lead', 'round trip scene');
assert(loaded.footswitches.D === 91, 'round trip footswitch');
assert(S.getScene(loaded, 91, 1).mask === 0x23A, 'round trip mask');

const text = S.exportState(data);
const imported = S.importState(text);
assert(imported.scenes[91][1].name === 'Clean Lead' && imported.footswitches.A === 0, 'export/import round trip');
let threw = false;
try { S.importState('{"device":"GP-50","scenes":{}}'); } catch (err) { threw = true; }
assert(threw, 'import rejects other device');
assert(JSON.stringify(S.maskBits(0x23A)) === JSON.stringify([false, true, false, true, true, true, false, false, false, true]), 'maskBits');
assert(S.maskFromBits(S.maskBits(0x23A)) === 0x23A, 'maskFromBits');
assert(S.assignFootswitch(data, 'C', 0), 'assign C');
assert(S.clearScene(data, 91, 1), 'clearScene');
assert(S.getScene(data, 91, 1) === null, 'scene cleared');
assert(S.load({ getItem() { return '{bad json'; } }).version === 1, 'load tolerates corrupt JSON');
assert(!S.save({ setItem() { throw new Error('quota'); } }, data), 'save reports failure');
console.log('ALL STORE TESTS PASSED');
