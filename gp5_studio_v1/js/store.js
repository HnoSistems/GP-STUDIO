/* GP-5 Studio V1 — datos del editor guardados en el navegador.
 * Escenas (por patch, 1..8) y asignaciones de footswitches A..D.
 * Sin dependencias del DOM; se puede probar en Node con un storage falso.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'gp5_studio_v1_editor_data';
  const VERSION = 1;
  const DEVICE = 'GP-5';
  const PATCH_COUNT = 100;
  const SCENE_COUNT = 8;
  const FS_KEYS = ['A', 'B', 'C', 'D'];

  function tr(source, params) {
    const i = root.GP5I18n;
    return i && typeof i.t === 'function' ? i.t(source, params) : source;
  }

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function createState() {
    return {
      version: VERSION,
      device: DEVICE,
      scenes: {},
      footswitches: { A: null, B: null, C: null, D: null },
      settings: { gapMs: 30 },
    };
  }

  function isSlot(value) {
    return Number.isInteger(value) && value >= 0 && value < PATCH_COUNT;
  }

  function isSceneIndex(value) {
    return Number.isInteger(value) && value >= 1 && value <= SCENE_COUNT;
  }

  function sanitizeName(value) {
    return String(value == null ? '' : value).trim().slice(0, 10);
  }

  function sanitizeScene(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const mask = Number(raw.mask);
    if (!Number.isFinite(mask) || mask < 0 || mask > 0x3FF) return null;
    const capturedAt = typeof raw.capturedAt === 'string' ? raw.capturedAt.slice(0, 40) : null;
    return {
      name: sanitizeName(raw.name) || 'Escena',
      mask: mask & 0x3FF,
      capturedAt,
    };
  }

  function sanitizeState(raw) {
    const out = createState();
    if (!raw || typeof raw !== 'object') return out;
    if (raw.device && raw.device !== DEVICE) return out;
    if (raw.settings && typeof raw.settings === 'object') {
      const gap = Number(raw.settings.gapMs);
      if (Number.isFinite(gap)) out.settings.gapMs = Math.min(500, Math.max(0, Math.round(gap)));
    }
    if (raw.scenes && typeof raw.scenes === 'object') {
      for (const [slotKey, bucket] of Object.entries(raw.scenes)) {
        const slot = Number(slotKey);
        if (!isSlot(slot) || !bucket || typeof bucket !== 'object') continue;
        const clean = {};
        for (let i = 1; i <= SCENE_COUNT; i++) {
          const scene = sanitizeScene(bucket[i] != null ? bucket[i] : bucket[String(i)]);
          if (scene) clean[i] = scene;
        }
        if (Object.keys(clean).length) out.scenes[slot] = clean;
      }
    }
    if (raw.footswitches && typeof raw.footswitches === 'object') {
      for (const key of FS_KEYS) {
        const value = raw.footswitches[key];
        const slot = value === null || value === undefined || value === '' ? null : Number(value);
        out.footswitches[key] = isSlot(slot) ? slot : null;
      }
    }
    return out;
  }

  function load(storage) {
    try {
      const text = storage && storage.getItem(STORAGE_KEY);
      return sanitizeState(text ? JSON.parse(text) : null);
    } catch (err) {
      return createState();
    }
  }

  function save(storage, state) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(sanitizeState(state)));
      return true;
    } catch (err) {
      return false;
    }
  }

  function getScene(state, slot, index) {
    if (!state || !isSlot(slot) || !isSceneIndex(index)) return null;
    const bucket = state.scenes[slot];
    return bucket && bucket[index] ? clone(bucket[index]) : null;
  }

  function setScene(state, slot, index, scene) {
    if (!state || !isSlot(slot) || !isSceneIndex(index)) return false;
    const clean = sanitizeScene(scene);
    if (!clean) return false;
    if (!state.scenes[slot]) state.scenes[slot] = {};
    state.scenes[slot][index] = clean;
    return true;
  }

  function clearScene(state, slot, index) {
    if (!state || !isSlot(slot) || !isSceneIndex(index)) return false;
    const bucket = state.scenes[slot];
    if (!bucket || !bucket[index]) return false;
    delete bucket[index];
    if (!Object.keys(bucket).length) delete state.scenes[slot];
    return true;
  }

  function assignFootswitch(state, key, slot) {
    if (!state || !FS_KEYS.includes(key)) return false;
    if (slot === null || slot === undefined || slot === '') {
      state.footswitches[key] = null;
      return true;
    }
    const n = Number(slot);
    if (!isSlot(n)) return false;
    state.footswitches[key] = n;
    return true;
  }

  function maskBits(mask) {
    const bits = [];
    for (let i = 0; i < 10; i++) bits.push(Boolean((Number(mask) >>> i) & 1));
    return bits;
  }

  function maskFromBits(bits) {
    let mask = 0;
    for (let i = 0; i < 10; i++) if (bits[i]) mask |= (1 << i);
    return mask & 0x3FF;
  }

  function exportState(state) {
    const clean = sanitizeState(state);
    return JSON.stringify({
      format: 'gp5-studio-v1-editor-data',
      version: VERSION,
      device: DEVICE,
      exportedAt: new Date().toISOString(),
      scenes: clean.scenes,
      footswitches: clean.footswitches,
      settings: clean.settings,
    }, null, 2);
  }

  function importState(text) {
    let parsed;
    try {
      parsed = JSON.parse(String(text));
    } catch (err) {
      throw new Error(tr('El archivo no contiene un objeto JSON válido.'));
    }
    if (!parsed || typeof parsed !== 'object') throw new Error(tr('El archivo no contiene un objeto JSON válido.'));
    if (parsed.device && parsed.device !== DEVICE) {
      throw new Error(tr('El archivo es para {device}, no para {target}.', { device: parsed.device, target: DEVICE }));
    }
    if (parsed.format && parsed.format !== 'gp5-studio-v1-editor-data') {
      throw new Error(tr('El archivo no tiene el formato de datos del editor GP-5 Studio V1.'));
    }
    return sanitizeState(parsed);
  }

  root.GP5EditorStore = {
    STORAGE_KEY, VERSION, DEVICE, PATCH_COUNT, SCENE_COUNT, FS_KEYS,
    createState, sanitizeState, sanitizeScene, sanitizeName, isSlot, isSceneIndex,
    load, save, getScene, setScene, clearScene, assignFootswitch,
    maskBits, maskFromBits, exportState, importState,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
