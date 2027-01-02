/* GP SERIE STUDIO 1.8.0 — interacción en vivo con el pedal.
 * Lee, selecciona, edita modelos, bypass, parámetros y orden en GP-180, y
 * recuerda escenas locales. Incluye Monitor MIDI sobre la pantalla azul.
 * Los cambios en vivo no guardan presets en la memoria del pedal.
 */
(function () {
  'use strict';

  const DATA = window.GP_STUDIO_DATA;
  if (!DATA) {
    console.error('GP_STUDIO_DATA no está disponible.');
    return;
  }

  const effectTypes = DATA.effectTypes;
  const devices = DATA.devices;
  const READERS = window.GP_MIDI_READ;
  const I18N = window.GP_STUDIO_I18N;
  const CATALOG = window.GP_REAL_CATALOG || { gp5: {}, gp180: {} };
  const t = (source, params) => (I18N && typeof I18N.t === 'function' ? I18N.t(source, params) : source);
  const PARAM_INDEX = window.GP_REAL_PARAM_INDEX || {};
  const SCENE_COUNT = 8;
  const SCENE_KEY = 'gp_studio_scenes_v1';
  const PARAM_VIEW_KEY = 'gp_studio_param_view';
  const SCENE_BITS = { gp5: 10, gp180: 12 };
  const STORAGE_TYPES = {
    gp5: ['NR', 'PRE', 'DST', 'AMP', 'CAB', 'EQ', 'MOD', 'DLY', 'RVB', 'N2S'],
    gp180: ['PRE', 'WAH', 'DST', 'N2S', 'AMP', 'NR', 'CAB', 'EQ', 'MOD', 'DLY', 'RVB', 'VOL']
  };
  const MONITOR_MAX = 500;
  /* El GP-180 no entrega el % de DSP por el protocolo comunitario.
     Esta es una estimación local —no una medición— para la UI y para
     atenuar modelos que, con la cadena activa, superarían el 100 %. */
  const DSP_ESTIMATE = {
    max: 100,
    mediumAt: 60,
    criticalAt: 85,
    perParam: 0.35,
    base: {
      NR: 1.5, PRE: 2.2, WAH: 2, DST: 6.5, N2S: 26, AMP: 12.2,
      CAB: 21.5, EQ: 1.2, MOD: 4, DLY: 4.8, RVB: 4.8, VOL: 0.3
    }
  };
  const monitoredInputs = new WeakSet();
  const monitoredOutputs = new WeakSet();

  /* Las lecturas y selecciones WebMIDI se serializan para que el sondeo de
     cambios físicos no compita con una acción del usuario. */
  const io = { queue: Promise.resolve(), pending: 0 };

  function enqueueIo(task) {
    io.pending += 1;
    const run = io.queue.then(task, task);
    io.queue = run.catch(() => {}).finally(() => {
      io.pending -= 1;
    });
    return run;
  }

  function emptySceneStore() {
    return { version: 1, gp5: {}, gp180: {} };
  }

  function sanitizeSceneStore(raw) {
    const out = emptySceneStore();
    if (!raw || typeof raw !== 'object') return out;

    Object.keys(SCENE_BITS).forEach((family) => {
      const source = raw[family];
      if (!source || typeof source !== 'object') return;
      Object.keys(source).forEach((slotKey) => {
        const slot = Number(slotKey);
        if (!Number.isInteger(slot) || slot < 0 || slot >= devices[family].patchCount) return;
        const bucket = source[slotKey];
        if (!bucket || typeof bucket !== 'object') return;
        const clean = {};
        for (let i = 1; i <= SCENE_COUNT; i++) {
          const scene = bucket[i] != null ? bucket[i] : bucket[String(i)];
          if (!scene || typeof scene !== 'object') continue;
          const mask = Number(scene.mask);
          if (!Number.isFinite(mask) || mask < 0 || mask >= (1 << SCENE_BITS[family])) continue;
          clean[String(i)] = {
            mask: mask >>> 0,
            capturedAt: typeof scene.capturedAt === 'string' ? scene.capturedAt.slice(0, 40) : null
          };
        }
        if (Object.keys(clean).length) out[family][String(slot)] = clean;
      });
    });
    return out;
  }

  function loadSceneStore() {
    try {
      const raw = window.localStorage.getItem(SCENE_KEY);
      return sanitizeSceneStore(raw ? JSON.parse(raw) : null);
    } catch (error) {
      return emptySceneStore();
    }
  }

  function saveSceneStore() {
    try {
      window.localStorage.setItem(SCENE_KEY, JSON.stringify(state.scenes));
      return true;
    } catch (error) {
      return false;
    }
  }

  function sceneBucket(family, slot) {
    if (!state.scenes || !state.scenes[family]) return null;
    return state.scenes[family][String(slot)] || null;
  }

  function getLocalScene(family, slot, index) {
    const bucket = sceneBucket(family, slot);
    return bucket ? (bucket[String(index)] || null) : null;
  }

  function setLocalScene(family, slot, index, scene) {
    if (!state.scenes) state.scenes = emptySceneStore();
    if (!state.scenes[family]) state.scenes[family] = {};
    const key = String(slot);
    if (!state.scenes[family][key]) state.scenes[family][key] = {};
    state.scenes[family][key][String(index)] = scene;
  }

  function clearLocalScene(family, slot, index) {
    const bucket = sceneBucket(family, slot);
    if (!bucket) return;
    delete bucket[String(index)];
    if (!Object.keys(bucket).length) {
      delete state.scenes[family][String(slot)];
    }
  }

  function sceneMaskForPatch(family, patch) {
    if (!patch) return null;
    if (family === 'gp5') {
      return patch.bypassMask == null ? null : (patch.bypassMask & 0x3ff);
    }
    let mask = 0;
    (patch.blocks || []).forEach((block, index) => {
      if (block && block.enabled) mask |= (1 << index);
    });
    return mask & 0xfff;
  }

  function currentPatchMask(family) {
    return sceneMaskForPatch(family, state.deviceData[family] &&
      (state.deviceData[family].previewPatch || state.deviceData[family].activePatch));
  }

  function currentSceneMatch(family) {
    const slot = Number.isInteger(state.deviceData[family].previewSlot)
      ? state.deviceData[family].previewSlot
      : state.deviceData[family].activeSlot;
    if (!Number.isInteger(slot)) return 0;
    const mask = currentPatchMask(family);
    if (mask == null) return 0;
    for (let i = 1; i <= SCENE_COUNT; i++) {
      const scene = getLocalScene(family, slot, i);
      if (scene && scene.mask === mask) return i;
    }
    return 0;
  }

  const ADJECTIVES = [
    'Midnight', 'Golden', 'Velvet', 'Neon', 'Amber', 'Silver', 'Electric', 'Coastal',
    'Cosmic', 'Vintage', 'Clean', 'Heavy', 'Liquid', 'Crimson', 'Magnetic', 'Rustic',
    'Wide', 'Deep', 'Bright', 'Southern', 'Northern', 'Hollow', 'Glass', 'Honey',
    'Copper', 'Storm', 'Dusty', 'Lunar', 'Solar', 'Quiet', 'Burning', 'Floating',
    'Modern', 'Analog', 'Broken', 'Satin', 'Open', 'Low', 'High', 'Blue'
  ];

  const NOUNS = [
    'Soul', 'Riff', 'Drive', 'Horizon', 'Dream', 'Pulse', 'Echo', 'Bloom',
    'Highway', 'Sunrise', 'Tide', 'Signal', 'Temple', 'Mirage', 'Groove', 'Church',
    'Fuse', 'Canvas', 'Orbit', 'Dust', 'Garden', 'Reverie', 'Thunder', 'Junction',
    'Static', 'Voyage', 'Ember', 'Haze', 'Arcade', 'Meadow', 'Crush', 'Fever',
    'Machine', 'Motion', 'Noise', 'Canyon', 'Room', 'Lantern', 'Avenue', 'Engine'
  ];

  function readParamView() {
    try {
      return window.localStorage.getItem(PARAM_VIEW_KEY) === 'fader' ? 'fader' : 'knob';
    } catch (error) {
      return 'knob';
    }
  }

  const state = {
    deviceKey: 'gp5',
    currentPreset: { gp5: 0, gp180: 0 },
    scene: 0,
    modelDialogModuleId: null,
    modules: [],
    selectedModuleId: null,
    search: '',
    openDrawer: null,
    settingsTab: 'background',
    paramView: readParamView(),
    drawerTrigger: null,
    draggingId: null,
    libraryNotice: null,
    midi: {
      supported: false,
      status: 'idle',
      access: null,
      devices: [],
      inputs: [],
      outputs: [],
      error: null
    },
    deviceData: {
      gp5: {
        names: null, activeSlot: null, activeName: null, firmware: null, warnings: [], error: null, readAt: null,
        activePatch: null, patchError: null, previewPatch: null, previewSlot: null
      },
      gp180: {
        names: null, activeSlot: null, activeName: null, firmware: null, warnings: [], error: null, readAt: null,
        activePatch: null, patchError: null, previewPatch: null, previewSlot: null
      }
    },
    read: {
      active: false,
      currentFamily: null,
      token: 0,
      reader: null,
      error: null
    },
    preview: {
      active: false,
      kind: null,
      family: null,
      slot: null,
      token: 0,
      reader: null,
      error: null
    },
    scenes: emptySceneStore(),
    monitor: {
      entries: [],
      max: MONITOR_MAX,
      autoScroll: true
    },
    sync: {
      timer: null,
      intervalMs: 2500
    }
  };

  const els = {
    chain: document.getElementById('chain'),
    knobGrid: document.getElementById('knobGrid'),
    footswitches: document.getElementById('footswitches'),
    modelSelect: document.getElementById('modelSelect'),
    selectedArt: document.getElementById('selectedArt'),
    selectedType: document.getElementById('selectedType'),
    selectedModel: document.getElementById('selectedModel'),
    bypassToggle: document.getElementById('bypassToggle'),
    bypassLabel: document.getElementById('bypassLabel'),
    moveLeft: document.getElementById('moveLeft'),
    moveRight: document.getElementById('moveRight'),
    moveLabel: document.getElementById('moveLabel'),
    paramHint: document.getElementById('paramHint'),
    paramViewButtons: document.querySelectorAll('[data-param-view]'),
    prevPreset: document.getElementById('prevPreset'),
    nextPreset: document.getElementById('nextPreset'),
    lcd: document.getElementById('lcd'),
    lcdDevice: document.getElementById('lcdDevice'),
    lcdKicker: document.getElementById('lcdKicker'),
    lcdPatch: document.getElementById('lcdPatch'),
    lcdScene: document.getElementById('lcdScene'),
    lcdData: document.getElementById('lcdData'),
    lcdDsp: document.getElementById('lcdDsp'),
    lcdDspValue: document.getElementById('lcdDspValue'),
    lcdArt: document.getElementById('lcdArt'),
    lcdName: document.getElementById('lcdName'),
    lcdSelectedType: document.getElementById('lcdSelectedType'),
    lcdSelectedModel: document.getElementById('lcdSelectedModel'),
    lcdSpec: document.getElementById('lcdSpec'),
    backdrop: document.getElementById('backdrop'),
    libraryDrawer: document.getElementById('libraryDrawer'),
    ideasDrawer: document.getElementById('ideasDrawer'),
    settingsDrawer: document.getElementById('settingsDrawer'),
    settingsTabs: document.querySelectorAll('[data-settings-tab]'),
    settingsPanels: document.querySelectorAll('[data-settings-panel]'),
    helpDialog: document.getElementById('helpDialog'),
    helpFrame: document.getElementById('helpFrame'),
    helpOpen: document.getElementById('helpOpen'),
    helpDownload: document.getElementById('helpDownload'),
    helpClose: document.getElementById('helpClose'),
    helpCloseX: document.getElementById('helpCloseX'),
    libraryDevice: document.getElementById('libraryDevice'),
    libraryCount: document.getElementById('libraryCount'),
    libraryFootnote: document.getElementById('libraryFootnote'),
    libraryNotice: document.getElementById('libraryNotice'),
    boardHint: document.getElementById('boardHint'),
    deckEmpty: document.getElementById('deckEmpty'),
    deckEmptyTitle: document.getElementById('deckEmptyTitle'),
    deckEmptyDetail: document.getElementById('deckEmptyDetail'),
    scenesHint: document.getElementById('scenesHint'),
    sceneExport: document.getElementById('sceneExport'),
    sceneImport: document.getElementById('sceneImport'),
    sceneImportFile: document.getElementById('sceneImportFile'),
    modelDialog: document.getElementById('modelDialog'),
    modelDialogClose: document.getElementById('modelDialogClose'),
    modelDialogTitle: document.getElementById('modelDialogTitle'),
    modelDialogContext: document.getElementById('modelDialogContext'),
    modelSearch: document.getElementById('modelSearch'),
    modelList: document.getElementById('modelList'),
    monitorDialog: document.getElementById('monitorDialog'),
    monitorLcd: document.getElementById('monitorLcd'),
    monitorLog: document.getElementById('monitorLog'),
    monitorAutoScroll: document.getElementById('monitorAutoScroll'),
    monitorClear: document.getElementById('monitorClear'),
    monitorClose: document.getElementById('monitorClose'),
    presetSearch: document.getElementById('presetSearch'),
    presetList: document.getElementById('presetList'),
    aboutDialog: document.getElementById('aboutDialog'),
    closeAbout: document.getElementById('closeAbout'),
    midiConnectBtn: document.getElementById('midiConnectBtn'),
    midiPillTitle: document.getElementById('midiPillTitle'),
    midiPillDetail: document.getElementById('midiPillDetail'),
    midiUnitLed: document.getElementById('midiUnitLed'),
    midiUnitTitle: document.getElementById('midiUnitTitle'),
    midiUnitDetail: document.getElementById('midiUnitDetail'),
    midiDialog: document.getElementById('midiDialog'),
    closeMidi: document.getElementById('closeMidi'),
    midiDialogStatus: document.getElementById('midiDialogStatus'),
    midiPorts: document.getElementById('midiPorts'),
    midiRead: document.getElementById('midiRead'),
    midiRescan: document.getElementById('midiRescan'),
    midiDisconnect: document.getElementById('midiDisconnect')
  };

  function currentDevice() {
    return devices[state.deviceKey];
  }

  function displayedPatch(family) {
    const data = state.deviceData[family];
    if (!data) return null;
    return data.previewPatch || data.activePatch || null;
  }

  function displayedSlot(family) {
    const data = state.deviceData[family];
    if (!data) return null;
    if (Number.isInteger(data.previewSlot)) return data.previewSlot;
    if (Number.isInteger(data.activeSlot)) return data.activeSlot;
    return null;
  }

  function isPreviewing(family) {
    const data = state.deviceData[family];
    return Boolean(data && data.previewPatch && Number.isInteger(data.previewSlot) && data.previewSlot !== data.activeSlot);
  }

  function currentPresetIndex() {
    const slot = displayedSlot(state.deviceKey);
    return Number.isInteger(slot) ? slot : 0;
  }

  function currentDeviceData() {
    return state.deviceData[state.deviceKey];
  }

  function presetNamesFor(family) {
    const data = state.deviceData[family];
    return data && Array.isArray(data.names) ? data.names : [];
  }

  function currentPresetName() {
    const patch = displayedPatch(state.deviceKey);
    if (patch && patch.name) return patch.name;
    const names = presetNamesFor(state.deviceKey);
    const index = currentPresetIndex();
    return names[index] || '—';
  }

  function currentRigStatus() {
    const family = state.deviceKey;
    const data = state.deviceData[family];
    const connected = completeMidiDevices().some((device) => device.family === family);

    if (!connected) {
      return {
        key: 'offline', tone: 'offline', badge: t('SIN DATOS'),
        lcdName: t('SIN CONEXIÓN'), lcdSpec: t('sin datos reales'),
        deckTitle: t('SIN CONEXIÓN'),
        deckDetail: t('Conecta un GP-5 o GP-180, pulsa «Conectar MIDI» y acepta el permiso. No se muestran datos demo.')
      };
    }

    if (state.read.active && (state.read.currentFamily === family || !displayedPatch(family))) {
      return {
        key: 'reading', tone: 'reading', badge: t('LEYENDO'),
        lcdName: t('LEYENDO DEL PEDAL…'), lcdSpec: t('consulta en curso'),
        deckTitle: t('LEYENDO DEL PEDAL'),
        deckDetail: t('Leyendo nombres, patch activo y cadena. Espera a que termine la lectura.')
      };
    }

    if (state.preview.active && state.preview.family === family) {
      const kind = state.preview.kind;
      if (kind === 'effect') {
        return {
          key: 'reading', tone: 'reading', badge: t('APLICANDO'),
          lcdName: t('CAMBIANDO EFECTO…'), lcdSpec: t('bypass en vivo · sin guardar'),
          deckTitle: t('CAMBIANDO EFECTO'),
          deckDetail: t('Enviando el nuevo estado del bloque y releyendo el patch activo.')
        };
      }
      if (kind === 'model') {
        return {
          key: 'reading', tone: 'reading', badge: t('MODELO'),
          lcdName: t('CAMBIANDO MODELO…'), lcdSpec: t('modelo en vivo · sin guardar'),
          deckTitle: t('CAMBIANDO MODELO'),
          deckDetail: t('Enviando el nuevo modelo del bloque y releyendo el patch activo.')
        };
      }
      if (kind === 'param') {
        return {
          key: 'reading', tone: 'reading', badge: t('PARÁM.'),
          lcdName: t('CAMBIANDO PARÁMETRO…'), lcdSpec: t('parámetro en vivo · sin guardar'),
          deckTitle: t('CAMBIANDO PARÁMETRO'),
          deckDetail: t('Enviando el valor del parámetro y releyendo el patch activo.')
        };
      }
      if (kind === 'order') {
        return {
          key: 'reading', tone: 'reading', badge: t('ORDEN'),
          lcdName: t('MOVIENDO BLOQUE…'), lcdSpec: t('orden en vivo · sin guardar'),
          deckTitle: t('MOVIENDO BLOQUE'),
          deckDetail: t('Enviando el nuevo orden de la cadena y releyendo el patch activo.')
        };
      }
      if (kind === 'scene') {
        return {
          key: 'reading', tone: 'reading', badge: t('ESCENA'),
          lcdName: t('RECORDANDO ESCENA…'), lcdSpec: t('solo bloques ON/OFF'),
          deckTitle: t('RECORDANDO ESCENA'),
          deckDetail: t('Aplicando el patrón ON/OFF de la escena local y releyendo el patch.')
        };
      }
      return {
        key: 'reading', tone: 'reading', badge: t('CAMBIANDO'),
        lcdName: t('CAMBIANDO PRESET…'), lcdSpec: t('enviando selección al pedal'),
        deckTitle: t('CAMBIANDO PRESET'),
        deckDetail: t('Enviando la selección al pedal y releyendo el patch activo.')
      };
    }

    if (displayedPatch(family)) {
      return {
        key: 'real',
        tone: 'real',
        badge: t('REAL'),
        lcdName: currentPresetName(),
        lcdSpec: t('cadena real del pedal'),
        deckTitle: t('SIN BLOQUE'),
        deckDetail: ''
      };
    }

    if (data.error) {
      return {
        key: 'error', tone: 'error', badge: t('ERROR'),
        lcdName: t('ERROR DE LECTURA'), lcdSpec: t('sin datos reales'),
        deckTitle: t('ERROR DE LECTURA'),
        deckDetail: data.error
      };
    }

    if (data.patchError) {
      return {
        key: 'error', tone: 'error', badge: t('SIN CADENA'),
        lcdName: currentPresetName(), lcdSpec: t('nombres leídos · cadena no leída'),
        deckTitle: t('SIN CADENA REAL'),
        deckDetail: data.patchError
      };
    }

    if (data.names) {
      return {
        key: 'no-chain', tone: 'error', badge: t('SIN CADENA'),
        lcdName: currentPresetName(), lcdSpec: t('nombres leídos · cadena no leída'),
        deckTitle: t('SIN CADENA REAL'),
        deckDetail: t('Los nombres se leyeron, pero el cuerpo del patch no está disponible.')
      };
    }

    return {
      key: 'waiting', tone: 'offline', badge: t('SIN DATOS'),
      lcdName: t('SIN DATOS DEL PEDAL'), lcdSpec: t('esperando lectura'),
      deckTitle: t('SIN DATOS DEL PEDAL'),
      deckDetail: t('Pedal detectado; esperando la lectura de nombres, patch activo y cadena.')
    };
  }

  function resetDeviceData() {
    ['gp5', 'gp180'].forEach((family) => {
      state.deviceData[family] = {
        names: null,
        activeSlot: null,
        activeName: null,
        firmware: null,
        warnings: [],
        error: null,
        readAt: null,
        activePatch: null,
        patchError: null,
        previewPatch: null,
        previewSlot: null
      };
    });
  }

  function setLibraryNotice(message) {
    state.libraryNotice = message || null;
    if (!els.libraryNotice) return;
    if (message) {
      els.libraryNotice.textContent = message;
      els.libraryNotice.hidden = false;
    } else {
      els.libraryNotice.textContent = '';
      els.libraryNotice.hidden = true;
    }
  }

  function selectedModule() {
    return state.modules.find((mod) => mod.id === state.selectedModuleId) || state.modules[0] || null;
  }

  function selectedModuleIndex() {
    const index = state.modules.findIndex((mod) => mod.id === state.selectedModuleId);
    return index >= 0 ? index : (state.modules.length ? 0 : -1);
  }

  function hashInt(value) {
    const x = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
    return Math.abs(Math.floor((x - Math.floor(x)) * 100000));
  }

  function padPresetNumber(device, index) {
    return String(index + 1).padStart(device.patchDigits, '0');
  }

  function snapParamValue(def, value) {
    const step = def.step || 1;
    const clamped = Math.max(def.min, Math.min(def.max, Number(value)));
    const snapped = def.min + Math.round((clamped - def.min) / step) * step;
    return Math.round(snapped * 1000) / 1000;
  }

  function formatParamValue(def, value) {
    const number = Number(value);
    const formatted = Number.isInteger(number)
      ? number.toLocaleString('en-US')
      : number.toLocaleString('en-US', { maximumFractionDigits: 1 });
    return formatted + (def.unit || '');
  }

  function makePresetNames(device) {
    const names = device.baseNames.slice(0, device.patchCount);
    const seen = new Set(names.map((name) => name.toLowerCase()));
    let counter = 0;

    while (names.length < device.patchCount && counter < 20000) {
      const adjective = ADJECTIVES[(counter * 7 + device.id.length * 3) % ADJECTIVES.length];
      const noun = NOUNS[(counter * 11 + device.id.charCodeAt(1)) % NOUNS.length];
      let candidate = adjective + ' ' + noun;
      let suffix = 1;
      while (seen.has(candidate.toLowerCase())) {
        candidate = adjective + ' ' + noun + ' ' + String(suffix).padStart(2, '0');
        suffix++;
      }
      seen.add(candidate.toLowerCase());
      names.push(candidate);
      counter++;
    }

    return names;
  }

  function buildModules(device, presetIndex) {
    return device.blocks.map((block, blockIndex) => {
      const effect = effectTypes[block.type];
      const modelKeys = Object.keys(effect.models);
      let modelKey = block.model;

      if (presetIndex !== 0 && modelKeys.length > 1) {
        modelKey = modelKeys[hashInt(presetIndex * 131 + blockIndex * 17) % modelKeys.length];
      }

      const params = {};
      effect.params.forEach((param, paramIndex) => {
        let value = param.value;
        if (presetIndex !== 0) {
          const span = param.max - param.min;
          const jitter = (hashInt(presetIndex * 97 + blockIndex * 31 + paramIndex * 7) % 21 - 10) / 100;
          value = snapParamValue(param, param.value + span * jitter);
        }
        params[param.key] = value;
      });

      const bypassable = ['MOD', 'DLY', 'RVB', 'WAH', 'DST'].includes(block.type);
      const active = presetIndex === 0
        ? true
        : !bypassable || (hashInt(presetIndex * 53 + blockIndex * 19) % 9 !== 0);

      return {
        id: block.type + '-' + blockIndex,
        type: block.type,
        modelKey: modelKey,
        active: active,
        params: params
      };
    });
  }

  /* ------------------------------------------------------------
     Patch real y módulos
     ------------------------------------------------------------ */

  function genericTypeImage(type) {
    const effect = effectTypes[type];
    const first = effect && Object.values(effect.models)[0];
    return first ? first.image : 'assets/effects/n2s.png';
  }

  function augmentCatalogParamIndex() {
    ['gp5', 'gp180'].forEach((family) => {
      const familyIndex = PARAM_INDEX[family] || {};
      Object.keys(familyIndex).forEach((type) => {
        const entries = CATALOG[family] && CATALOG[family][type];
        if (!entries) return;
        Object.keys(familyIndex[type] || {}).forEach((key) => {
          if (entries[key]) entries[key].a = familyIndex[type][key];
        });
      });
    });
  }

  function findCatalogEntry(family, type, fxid) {
    const models = CATALOG[family] || {};
    if (type && models[type] && models[type][String(fxid)]) {
      return { type: type, model: models[type][String(fxid)] };
    }
    for (const [candidateType, entries] of Object.entries(models)) {
      if (entries[String(fxid)]) return { type: candidateType, model: entries[String(fxid)] };
    }
    return { type: type, model: null };
  }

  function modelOptions(family, type) {
    const entries = CATALOG[family] && CATALOG[family][type];
    if (!entries) return [];
    return Object.keys(entries).map((key) => ({
      key: key,
      name: String(entries[key].n || key),
      paramCount: Array.isArray(entries[key].p) ? entries[key].p.length : 0
    })).filter((option) => {
      if (type !== 'VOL' && option.key === '100663299') return false;
      return option.name.length > 0;
    }).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  }

  function dspModelCost(family, type, modelKey, fallbackParamCount) {
    if (family !== 'gp180') return 0;
    const key = String(modelKey);
    if (type !== 'VOL' && key === '100663299') return 0;
    const found = findCatalogEntry(family, type, Number(key));
    const paramCount = found.model && Array.isArray(found.model.p)
      ? found.model.p.length
      : (Number(fallbackParamCount) || 0);
    const base = DSP_ESTIMATE.base[type];
    return (Number.isFinite(base) ? base : 2) + Math.max(0, paramCount) * DSP_ESTIMATE.perParam;
  }

  function dspCurrentEstimate(family) {
    if (family !== 'gp180') return null;
    let total = 0;
    state.modules.forEach((mod) => {
      if (!mod.active) return;
      total += dspModelCost(family, mod.type, mod.modelKey, mod.paramDefs ? mod.paramDefs.length : 0);
    });
    return total;
  }

  function dspEstimateWithCandidate(family, mod, candidateKey) {
    if (family !== 'gp180') return null;
    let total = 0;
    state.modules.forEach((item) => {
      if (!item.active) return;
      if (item.id === mod.id) {
        total += dspModelCost(family, item.type, candidateKey, 0);
      } else {
        total += dspModelCost(family, item.type, item.modelKey, item.paramDefs ? item.paramDefs.length : 0);
      }
    });
    return total;
  }

  function dspTone(percent) {
    if (!Number.isFinite(percent)) return 'normal';
    if (percent >= DSP_ESTIMATE.criticalAt) return 'critical';
    if (percent >= DSP_ESTIMATE.mediumAt) return 'medium';
    return 'normal';
  }

  function formatDspPercent(percent) {
    return Math.max(0, Math.round(Number(percent) || 0)) + '%';
  }

  function dspOptionAllowed(family, mod, candidateKey) {
    if (family !== 'gp180') return true;
    if (String(candidateKey) === String(mod.modelKey)) return true;
    if (!mod.active) return true;
    return dspEstimateWithCandidate(family, mod, candidateKey) <= DSP_ESTIMATE.max;
  }

  function realParamDefs(model, values) {
    const meta = model && Array.isArray(model.p) ? model.p : [];
    const count = meta.length || values.length;
    const defs = [];

    for (let i = 0; i < count; i++) {
      const item = meta[i] || ['P' + (i + 1), 0, 100, 1, ''];
      let min = Number(item[1]);
      let max = Number(item[2]);
      let step = Number(item[3]);
      if (!Number.isFinite(min)) min = 0;
      if (!Number.isFinite(max) || max === min) max = min + 1;
      if (!Number.isFinite(step) || step <= 0) step = 1;
      const indexed = Array.isArray(model && model.a) ? Number(model.a[i]) : NaN;
      const deviceIndex = Number.isInteger(indexed) && indexed >= 0 ? indexed : i;
      defs.push({
        key: 'p' + i,
        index: i,
        deviceIndex: deviceIndex,
        label: String(item[0] || ('P' + (i + 1))).trim().toUpperCase(),
        min: min,
        max: max,
        step: step,
        unit: String(item[4] || '')
      });
    }

    return defs;
  }

  function realModule(family, type, fxid, active, values, storageIndex, position, slot) {
    const found = findCatalogEntry(family, type, fxid);
    const finalType = found.type && effectTypes[found.type] ? found.type : type;
    const effect = effectTypes[finalType] || { label: finalType || '—', color: '#7d8796', models: {} };
    const model = found.model;
    const defs = realParamDefs(model, values || []);
    const params = {};
    defs.forEach((def) => {
      const rawValue = values && values[def.deviceIndex] !== undefined
        ? values[def.deviceIndex]
        : (values ? values[def.index] : undefined);
      params[def.key] = Number(rawValue) || 0;
    });

    return {
      id: 'real-' + family + '-' + (Number.isInteger(slot) ? slot : 'x') + '-' + position,
      type: finalType,
      modelKey: String(fxid),
      modelName: model && model.n ? model.n : 'fxid 0x' + Number(fxid).toString(16).toUpperCase(),
      label: effect.label || finalType,
      color: effect.color || '#7d8796',
      image: genericTypeImage(finalType),
      active: Boolean(active),
      params: params,
      paramDefs: defs,
      real: true,
      storageIndex: storageIndex,
      slot: slot
    };
  }

  function buildModulesFromPatch(family, patch) {
    if (!patch) return [];

    if (family === 'gp180') {
      return patch.chain.map((storageIndex, position) => {
        const block = patch.blocks[storageIndex];
        if (!block) return null;
        const type = STORAGE_TYPES.gp180[storageIndex] || 'AMP';
        return realModule(family, type, block.fxid, block.enabled, block.params, storageIndex, position, patch.slot);
      }).filter(Boolean);
    }

    if (family === 'gp5') {
      const mask = patch.bypassMask;
      return patch.chain.map((model, position) => {
        if (!model) return null;
        const type = STORAGE_TYPES.gp5[model.index] || 'AMP';
        const active = mask == null ? true : Boolean((mask >>> (model.index & 31)) & 1);
        const start = model.index * 8;
        const values = (patch.params80 || []).slice(start, start + 8);
        return realModule(family, type, model.fxid, active, values, model.index, position, patch.slot);
      }).filter(Boolean);
    }

    return [];
  }

  function applyDisplayedPatch(family, preserveSelection) {
    const previousModule = preserveSelection
      ? state.modules.find((item) => item.id === state.selectedModuleId)
      : null;
    const previousSelection = previousModule ? previousModule.id : null;
    const previousStorageIndex = previousModule && Number.isInteger(previousModule.storageIndex)
      ? previousModule.storageIndex
      : null;
    const patch = displayedPatch(family);
    state.modules = patch ? buildModulesFromPatch(family, patch) : [];
    const keptById = previousSelection
      ? state.modules.find((module) => module.id === previousSelection)
      : null;
    const keptByStorage = previousStorageIndex != null
      ? state.modules.find((module) => module.storageIndex === previousStorageIndex)
      : null;
    const selected = keptByStorage || keptById || state.modules.find((module) => module.type === 'AMP') || state.modules[0];
    state.selectedModuleId = selected ? selected.id : null;

    const slot = displayedSlot(family);
    if (Number.isInteger(slot)) state.currentPreset[family] = slot;
  }

  /* ------------------------------------------------------------
     Render
     ------------------------------------------------------------ */

  function renderAll() {
    document.body.dataset.device = state.deviceKey;

    document.querySelectorAll('.device-chip').forEach((button) => {
      const active = button.dataset.device === state.deviceKey;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    renderLCD();
    renderChain();
    renderDeck();
    renderConnectionUI();

    const status = currentRigStatus();
    if (els.boardHint) {
      els.boardHint.textContent = status.key === 'real'
        ? t('Cadena real · edición en vivo')
        : (status.key === 'reading' ? t('Leyendo del pedal…') : status.lcdSpec);
    }

    updateNavControls();

    if (state.openDrawer === 'library') renderLibrary();
  }

  function updateNavControls() {
    const family = state.deviceKey;
    const data = state.deviceData[family];
    const canBrowse = state.midi.status === 'connected'
      && data.names && data.names.length > 0
      && !state.read.active
      && !state.preview.active;

    els.prevPreset.disabled = !canBrowse;
    els.nextPreset.disabled = !canBrowse;
    els.prevPreset.title = canBrowse ? t('Cambiar el pedal al preset anterior') : t('Cambio de preset no disponible');
    els.nextPreset.title = canBrowse ? t('Cambiar el pedal al preset siguiente') : t('Cambio de preset no disponible');
  }

  function renderLCD() {
    const device = currentDevice();
    const status = currentRigStatus();
    const selected = selectedModule();
    const slot = displayedSlot(state.deviceKey);

    els.lcdDevice.textContent = device.name;
    els.lcdKicker.textContent = device.kicker;
    els.lcdPatch.textContent = (status.key === 'offline' || status.key === 'reading')
      ? '—'
      : (Number.isInteger(slot) ? 'PATCH ' + padPresetNumber(device, slot) : '—');
    const matchedScene = (status.key === 'offline' || status.key === 'reading') ? 0 : currentSceneMatch(state.deviceKey);
    els.lcdScene.textContent = matchedScene ? 'ESC ' + matchedScene : '—';
    els.lcdName.textContent = status.lcdName;

    if (selected) {
      els.lcdSelectedType.textContent = selected.label;
      els.lcdSelectedModel.textContent = selected.modelName;
    } else {
      els.lcdSelectedType.textContent = '—';
      els.lcdSelectedModel.textContent = t('sin bloque real');
    }

    els.lcdSpec.textContent = status.lcdSpec;
    els.lcdData.textContent = status.badge;
    els.lcdData.className = 'lcd-demo is-' + status.tone;
    renderDspIndicator();
    if (els.monitorDialog && els.monitorDialog.open) updateMonitorHeader();
  }

  function renderDspIndicator() {
    if (!els.lcdDsp || !els.lcdDspValue) return;
    const family = state.deviceKey;
    const canEstimate = family === 'gp180' && state.modules.length > 0;
    els.lcdDsp.hidden = !canEstimate;
    if (!canEstimate) {
      els.lcdDspValue.textContent = 'DSP ≈—';
      els.lcdDsp.className = 'lcd-dsp';
      return;
    }

    const percent = dspCurrentEstimate(family);
    const tone = dspTone(percent);
    const level = tone === 'critical'
      ? t('carga crítica')
      : (tone === 'medium' ? t('carga media-alta') : t('carga normal'));
    const formatted = formatDspPercent(percent);
    els.lcdDsp.className = 'lcd-dsp is-' + tone;
    els.lcdDspValue.textContent = t('DSP ≈ {value}', { value: formatted });
    els.lcdDsp.title = t('DSP estimado {value} · {level}. Estimación local basada en los bloques activos; no es una medición del GP-180.', {
      value: formatted,
      level: level
    });
    els.lcdDsp.setAttribute('aria-label', t('Consumo DSP estimado {value}, {level}', {
      value: formatted,
      level: level
    }));
  }

  function renderChain() {
    if (!state.modules.length) {
      const status = currentRigStatus();
      els.chain.innerHTML = '<div class="chain-empty"><strong>' + escapeHtml(status.deckTitle) + '</strong><br>' + escapeHtml(status.deckDetail) + '</div>';
      return;
    }

    const canBypass = canEditBypass();
    els.chain.innerHTML = state.modules.map((mod) => {
      const selected = mod.id === state.selectedModuleId;
      const classes = ['pedal'];
      if (selected) classes.push('is-selected');
      if (!mod.active) classes.push('is-bypassed');

      return [
        '<article class="' + classes.join(' ') + '" data-module-id="' + mod.id + '" draggable="false" style="--effect-color:' + mod.color + '">',
        '  <button type="button" class="pedal-select" data-select="' + mod.id + '" aria-label="' + escapeHtml(t('Seleccionar {name}', { name: mod.label + ' ' + mod.modelName })) + '">',
        '    <span class="pedal-art"><img src="' + mod.image + '" alt="' + escapeHtml(mod.label + ' ' + mod.modelName) + '" draggable="false"></span>',
        '    <span class="pedal-plate"><span class="pedal-type">' + escapeHtml(mod.label) + '</span><span class="pedal-model">' + escapeHtml(mod.modelName) + '</span></span>',
        '  </button>',
        '  <button type="button" class="pedal-led" data-bypass="' + mod.id + '"' + (canBypass ? '' : ' disabled') + ' aria-label="' + escapeHtml(t(mod.active ? 'Desactivar {name} en el pedal' : 'Activar {name} en el pedal', { name: mod.label + ' ' + mod.modelName })) + '" aria-pressed="' + String(mod.active) + '" title="' + escapeHtml(t(canBypass ? 'Cambiar bypass en el pedal (en vivo, sin guardar)' : 'Bypass no disponible')) + '"></button>',
        '</article>'
      ].join('');
    }).join('');
  }

  function syncParamViewUI() {
    const fader = state.paramView === 'fader';
    if (els.paramViewButtons) {
      els.paramViewButtons.forEach((button) => {
        const active = button.dataset.paramView === state.paramView;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    }
    if (els.knobGrid) els.knobGrid.classList.toggle('is-faders', fader);
  }

  function setParamView(view) {
    const next = view === 'fader' ? 'fader' : 'knob';
    if (next === state.paramView) return;
    state.paramView = next;
    try {
      window.localStorage.setItem(PARAM_VIEW_KEY, next);
    } catch (error) { /* almacenamiento no disponible */ }
    renderDeck();
  }

  function renderDeck() {
    syncParamViewUI();
    const mod = selectedModule();
    const status = currentRigStatus();

    if (!mod) {
      els.deckEmpty.hidden = false;
      els.deckEmptyTitle.textContent = status.deckTitle;
      els.deckEmptyDetail.textContent = status.deckDetail;

      els.selectedArt.removeAttribute('src');
      els.selectedArt.alt = '';
      if (els.lcdArt) els.lcdArt.removeAttribute('src');
      els.lcd.classList.remove('has-lcd-art');
      els.selectedType.textContent = '—';
      els.selectedModel.textContent = t('Sin bloque real');
      els.modelSelect.innerHTML = '';
      els.modelSelect.disabled = true;

      els.bypassToggle.classList.remove('is-on');
      els.bypassToggle.disabled = true;
      els.bypassToggle.setAttribute('aria-pressed', 'false');
      els.bypassLabel.textContent = t('SIN BLOQUE');

      els.moveLeft.disabled = true;
      els.moveRight.disabled = true;
      els.moveLeft.title = t('Sin bloque real seleccionado.');
      els.moveRight.title = t('Sin bloque real seleccionado.');
      if (els.moveLabel) {
        els.moveLabel.textContent = t('MOVER');
        els.moveLabel.title = '';
      }
      els.modelSelect.disabled = true;
      els.modelSelect.title = t('Sin bloque real seleccionado.');
      els.paramHint.textContent = t('sin datos reales');
      els.knobGrid.innerHTML = '';
      renderScenes();
      return;
    }

    els.deckEmpty.hidden = true;

    els.selectedArt.src = mod.image;
    els.selectedArt.alt = mod.label + ' ' + mod.modelName;
    if (els.lcdArt) els.lcdArt.src = mod.image;
    els.lcd.classList.add('has-lcd-art');
    els.selectedType.textContent = mod.label;
    els.selectedModel.textContent = mod.modelName;

    const canBypass = canEditBypass();
    const options = modelOptions(state.deviceKey, mod.type);
    const hasCurrent = options.some((option) => String(option.key) === String(mod.modelKey));
    const list = options.map((option) => {
      const blocked = state.deviceKey === 'gp180' && !dspOptionAllowed(state.deviceKey, mod, option.key);
      const estimate = state.deviceKey === 'gp180'
        ? dspEstimateWithCandidate(state.deviceKey, mod, option.key)
        : null;
      const label = option.name + (blocked ? ' · ' + t('DSP insuficiente') : '');
      const title = estimate == null
        ? ''
        : ' title="' + escapeHtml(t('DSP estimado ≈ {value}', { value: formatDspPercent(estimate) })) + '"';
      return '<option value="' + escapeHtml(option.key) + '"' + (blocked ? ' disabled' : '') + title + '>'
        + escapeHtml(label) + '</option>';
    });
    if (!hasCurrent) {
      list.unshift('<option value="' + escapeHtml(mod.modelKey) + '">' + escapeHtml(mod.modelName) + '</option>');
    }
    els.modelSelect.innerHTML = list.join('');
    if (hasCurrent || !options.length) els.modelSelect.value = mod.modelKey;
    els.modelSelect.disabled = !canBypass || !options.length;
    els.modelSelect.title = canBypass
      ? t('Elegir modelo de efecto en el pedal (en vivo, sin guardar)')
        + (state.deviceKey === 'gp180' ? ' · ' + t('DSP estimado local') : '')
      : t('Modelo no disponible');

    els.bypassToggle.classList.toggle('is-on', mod.active);
    els.bypassToggle.disabled = !canBypass;
    els.bypassToggle.title = canBypass
      ? t('Cambiar bypass en el pedal (en vivo, sin guardar)')
      : t('Bypass no disponible');
    els.bypassToggle.setAttribute('aria-pressed', String(mod.active));
    els.bypassLabel.textContent = mod.active ? t('EN CIRCUITO') : t('BYPASS');

    const index = selectedModuleIndex();
    const canMove = state.deviceKey === 'gp180' && canBypass;
    const moveReason = state.deviceKey === 'gp5'
      ? t('Mover bloques no está disponible en GP-5: no hay comando comunitario en vivo.')
      : t('Mover bloque disponible solo con un GP-180 conectado y un patch leído.');
    if (els.moveLabel) {
      els.moveLabel.textContent = state.deviceKey === 'gp5' ? t('MOVER · GP-180') : t('MOVER');
      els.moveLabel.title = state.deviceKey === 'gp5' ? moveReason : '';
    }
    const leftBlocked = index <= 0;
    const rightBlocked = index < 0 || index >= state.modules.length - 1;
    els.moveLeft.disabled = !canMove || leftBlocked;
    els.moveRight.disabled = !canMove || rightBlocked;
    els.moveLeft.title = !canMove
      ? moveReason
      : (leftBlocked ? t('El bloque ya está al inicio de la cadena.') : t('Mover bloque a la izquierda (en vivo, sin guardar)'));
    els.moveRight.title = !canMove
      ? moveReason
      : (rightBlocked ? t('El bloque ya está al final de la cadena.') : t('Mover bloque a la derecha (en vivo, sin guardar)'));

    const canParams = canBypass;
    els.paramHint.textContent = canParams
      ? t('en vivo · {count} controles', { count: mod.paramDefs.length })
      : t('solo lectura · {count} controles', { count: mod.paramDefs.length });

    els.knobGrid.innerHTML = '';
    mod.paramDefs.forEach((param) => {
      const knob = createKnob(param, mod.params[param.key], null, {
        readOnly: !canParams,
        raw: true,
        variant: state.paramView === 'fader' ? 'fader' : 'knob',
        onCommit: (value) => applyParameterState(state.deviceKey, mod.id, param.key, value)
      });
      els.knobGrid.appendChild(knob);
    });

    renderScenes();
  }

  function renderScenes() {
    const family = state.deviceKey;
    const data = state.deviceData[family];
    const slot = displayedSlot(family);
    const busy = state.read.active || state.preview.active;
    const connected = state.midi.status === 'connected';

    if (!data.activePatch || !Number.isInteger(slot)) {
      els.footswitches.innerHTML = '<div class="scenes-empty">'
        + escapeHtml(busy ? t('Actualizando escenas…') : t('Conecta y lee un preset para capturar escenas locales.'))
        + '</div>';
      if (els.scenesHint) els.scenesHint.textContent = t('local');
      state.scene = 0;
      return;
    }

    const bits = SCENE_BITS[family] || 10;
    const match = currentSceneMatch(family);
    const canUse = connected && !busy;
    let storedCount = 0;
    const cells = [];

    for (let sceneIndex = 1; sceneIndex <= SCENE_COUNT; sceneIndex++) {
      const scene = getLocalScene(family, slot, sceneIndex);
      if (scene) storedCount++;
      const mask = scene ? scene.mask : 0;
      const current = Boolean(scene && match === sceneIndex);
      const dots = [];
      for (let bit = 0; bit < bits; bit++) {
        dots.push('<span class="scene-dot' + (((mask >>> bit) & 1) ? ' is-on' : '') + '"></span>');
      }
      const title = scene
        ? (current
          ? t('Escena {index} activa', { index: sceneIndex })
          : t('Recordar escena {index} (solo ON/OFF)', { index: sceneIndex }))
        : t('Capturar estado actual como escena {index}', { index: sceneIndex });
      const disabled = canUse ? '' : ' disabled';

      cells.push([
        '<div class="scene-cell">',
        '  <button type="button" class="scene-tile' + (scene ? ' is-filled' : ' is-empty') + (current ? ' is-current' : '') + '" data-scene="' + sceneIndex + '"' + disabled + ' title="' + escapeHtml(title) + '" aria-label="' + escapeHtml(title) + '">',
        '    <span class="scene-number">' + sceneIndex + '</span>',
        '    <span class="scene-visual" aria-hidden="true">' + (scene ? dots.join('') : '<span class="scene-plus">+</span>') + '</span>',
        '  </button>',
        (scene ? '  <button type="button" class="scene-delete" data-scene-delete="' + sceneIndex + '"' + disabled + ' title="' + escapeHtml(t('Borrar escena {index}', { index: sceneIndex })) + '" aria-label="' + escapeHtml(t('Borrar escena {index}', { index: sceneIndex })) + '">×</button>' : ''),
        '</div>'
      ].join(''));
    }

    els.footswitches.innerHTML = cells.join('');
    if (els.scenesHint) {
      els.scenesHint.textContent = busy
        ? t('actualizando…')
        : (match
          ? t('escena {index} · local', { index: match })
          : t('local · {count}/{total}', { count: storedCount, total: SCENE_COUNT }));
    }
    state.scene = match;
  }

  function renderLibrary() {
    const device = currentDevice();
    const status = currentRigStatus();
    const data = currentDeviceData();
    const query = state.search.trim().toLowerCase();
    const names = presetNamesFor(state.deviceKey);
    const visible = [];

    els.libraryDevice.textContent = device.name;

    if (!names.length) {
      els.libraryCount.textContent = status.key === 'reading'
        ? t('leyendo…')
        : (status.key === 'offline' ? t('sin conexión') : t('sin datos'));
      els.presetSearch.disabled = true;

      let message = t('Sin conexión. Conecta un pedal y pulsa «Conectar MIDI».');
      if (status.key === 'reading') message = t('Leyendo nombres del pedal…');
      else if (status.key === 'offline') message = t('Conecta un GP-5 o GP-180 y pulsa «Conectar MIDI» para leer sus presets.');
      else if (status.key === 'error') message = status.deckTitle + ': ' + status.deckDetail;
      else if (status.key === 'waiting') message = t('Pedal detectado; esperando la lectura de nombres.');

      els.presetList.innerHTML = '<div class="preset-empty">' + escapeHtml(message) + '</div>';
      if (els.libraryFootnote) {
        els.libraryFootnote.textContent = status.key === 'offline'
          ? t('Sin conexión: no hay datos reales para mostrar.')
          : (status.key === 'reading' ? t('Lectura en curso; espera a que termine.') : t('Sin nombres reales disponibles todavía.'));
      }
      return;
    }

    els.presetSearch.disabled = false;

    names.forEach((name, index) => {
      const number = padPresetNumber(device, index);
      if (!query || name.toLowerCase().includes(query) || number.includes(query)) {
        visible.push({ name: name, index: index, number: number });
      }
    });

    els.libraryCount.textContent = query
      ? t('{visible} de {total} presets', { visible: visible.length, total: names.length })
      : t('{total} presets', { total: names.length });

    if (els.libraryFootnote) {
      if (state.deviceKey === 'gp5') {
        els.libraryFootnote.textContent = t('Nombres reales del GP-5. Toca un preset para cambiarlo en el pedal (envía CC#0, canal 1).');
      } else {
        els.libraryFootnote.textContent = t('Nombres reales del GP-180. Toca un preset para cambiarlo en el pedal.');
      }
    }

    if (!visible.length) {
      els.presetList.innerHTML = '<div class="preset-empty">' + escapeHtml(t('Sin resultados para “{query}”.', { query: state.search.trim() })) + '</div>';
      return;
    }

    const currentIndex = currentPresetIndex();
    els.presetList.innerHTML = visible.map((item) => {
      const title = item.index === currentIndex
        ? t('Preset activo en el pedal')
        : t('Cambiar el pedal a este preset');

      return [
        '<button type="button" class="preset-item' + (item.index === currentIndex ? ' is-current' : '') + '" data-preset-index="' + item.index + '"' + (item.index === currentIndex ? ' aria-current="true"' : '') + ' title="' + escapeHtml(title) + '">',
        '  <span class="preset-number">' + item.number + '</span>',
        '  <span class="preset-name">' + escapeHtml(item.name) + '</span>',
        '</button>'
      ].join('');
    }).join('');
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /* ------------------------------------------------------------
     Selección, bypass, modelo, orden y escenas
     ------------------------------------------------------------ */

  function selectModule(moduleId) {
    if (!moduleId || moduleId === state.selectedModuleId) return;
    state.selectedModuleId = moduleId;

    els.chain.querySelectorAll('.pedal').forEach((pedal) => {
      pedal.classList.toggle('is-selected', pedal.dataset.moduleId === moduleId);
    });

    renderDeck();
    renderLCD();
  }

  function selectDevice(deviceKey) {
    if (!devices[deviceKey] || deviceKey === state.deviceKey) return;
    if (state.midi.status !== 'connected' || !isFamilyDetected(deviceKey)) return;

    state.deviceKey = deviceKey;
    state.scene = 0;
    state.preview.error = null;
    setLibraryNotice(null);
    applyDisplayedPatch(deviceKey);
    renderAll();
    if (state.openDrawer === 'settings' && window.GP_STUDIO_APPEARANCE_THEME) {
      window.GP_STUDIO_APPEARANCE_THEME.sync();
    }
  }

  async function selectPresetNow(family, slot) {
    if (!READERS) {
      setLibraryNotice(t('El módulo de lectura no está cargado.'));
      return;
    }
    if (state.preview.active || state.read.active) return;

    const target = completeMidiDevices().find((device) => device.family === family);
    if (!target) {
      setLibraryNotice(t('No hay un dispositivo conectado para cambiar de preset.'));
      return;
    }

    const token = ++state.preview.token;
    state.preview.active = true;
    state.preview.kind = 'preset';
    state.preview.family = family;
    state.preview.slot = slot;
    state.preview.error = null;
    setLibraryNotice(null);
    renderAll();
    if (els.midiDialog.open) renderMidiDialog();

    let reader = null;
    try {
      reader = family === 'gp5'
        ? new READERS.Gp5Reader(target.input, target.output)
        : new READERS.Gp180Reader(target.input, target.output);
      state.preview.reader = reader;

      if (family === 'gp5') {
        // CC#0 en canal 1: el GP-5 ignora Program Change para recordar preset.
        const result = await reader.selectPreset(slot, 1);
        if (token !== state.preview.token) return;
        if (result.activeSlot !== slot) {
          const actual = Number.isInteger(result.activeSlot)
            ? t('quedó en {number}', { number: String(result.activeSlot + 1).padStart(2, '0') })
            : t('no confirmó el patch activo');
          throw new Error(t('El GP-5 no cambió al preset {slot} ({actual}). Revisa el canal MIDI del pedal.', {
            slot: String(slot + 1).padStart(2, '0'),
            actual: actual
          }));
        }

        const data = state.deviceData.gp5;
        const chainWarning = (result.warnings || []).find((warning) => /Cadena/i.test(warning));
        data.activeSlot = result.activeSlot;
        data.activeName = data.names && data.names[slot] ? data.names[slot] : null;
        data.activePatch = result.patch || null;
        data.patchError = result.patch ? null : (chainWarning || t('No se pudo leer la cadena después de cambiar de preset.'));
        data.warnings = (result.warnings || []).slice();
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        state.currentPreset.gp5 = result.activeSlot;
        applyDisplayedPatch('gp5');
      } else {
        const patch = await reader.selectStoredPatch(slot);
        if (token !== state.preview.token) return;
        const data = state.deviceData.gp180;
        data.activeSlot = Number.isInteger(patch.slot) ? patch.slot : slot;
        data.activeName = patch.name || null;
        data.activePatch = patch;
        data.patchError = null;
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        state.currentPreset.gp180 = data.activeSlot;
        applyDisplayedPatch('gp180');
      }

      state.preview.error = null;
    } catch (error) {
      if (token === state.preview.token) {
        state.preview.error = readErrorText(error);
        setLibraryNotice(t('No se pudo cambiar el preset: {error}', { error: state.preview.error }));
      }
    } finally {
      if (reader) {
        try { reader.close(); } catch (error) { /* noop */ }
      }
      if (token === state.preview.token) {
        state.preview.active = false;
        state.preview.kind = null;
        state.preview.family = null;
        state.preview.slot = null;
        state.preview.reader = null;
        renderAll();
        if (els.midiDialog.open) renderMidiDialog();
      }
    }
  }

  function selectPresetOnPedal(family, slot) {
    return enqueueIo(() => selectPresetNow(family, slot));
  }

  function maskAfterChanges(baseMask, changes) {
    let mask = baseMask == null ? 0 : baseMask;
    (changes || []).forEach((change) => {
      if (change.on) mask |= (1 << change.index);
      else mask &= ~(1 << change.index);
    });
    return mask;
  }

  async function applyModuleStatesNow(family, changes, kind) {
    if (!READERS || state.read.active || state.preview.active) return;
    const target = completeMidiDevices().find((device) => device.family === family);
    if (!target || !state.deviceData[family].activePatch) return;

    const baseMask = currentPatchMask(family);
    if (baseMask == null) {
      setLibraryNotice(t('No hay un estado de bloques divisible para ese preset.'));
      return;
    }
    const expectedMask = maskAfterChanges(baseMask, changes);

    const token = ++state.preview.token;
    state.preview.active = true;
    state.preview.kind = kind || 'effect';
    state.preview.family = family;
    state.preview.slot = Number.isInteger(state.deviceData[family].activeSlot)
      ? state.deviceData[family].activeSlot
      : null;
    state.preview.error = null;
    setLibraryNotice(null);
    renderAll();

    let reader = null;
    try {
      reader = family === 'gp5'
        ? new READERS.Gp5Reader(target.input, target.output)
        : new READERS.Gp180Reader(target.input, target.output);
      state.preview.reader = reader;

      if (family === 'gp5') {
        const result = await reader.setModulesEnabled(changes);
        if (token !== state.preview.token) return;
        const data = state.deviceData.gp5;
        const chainWarning = (result.warnings || []).find((warning) => /Cadena|Patch activo GP-5/i.test(warning));
        data.activeSlot = Number.isInteger(result.activeSlot) ? result.activeSlot : data.activeSlot;
        data.activeName = data.names && Number.isInteger(data.activeSlot) ? data.names[data.activeSlot] : data.activeName;
        data.activePatch = result.patch || null;
        data.patchError = result.patch ? null : (chainWarning || t('No se pudo leer la cadena después de cambiar el bypass.'));
        data.warnings = result.warnings || [];
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        data.readAt = Date.now();
        if (Number.isInteger(data.activeSlot)) state.currentPreset.gp5 = data.activeSlot;
        applyDisplayedPatch('gp5', true);

        const actualMask = currentPatchMask('gp5');
        if (actualMask != null && (actualMask & 0x3ff) !== (expectedMask & 0x3ff)) {
          throw new Error(t('El GP-5 no confirmó el estado de los bloques (se releyó {actual} y se esperaba {expected}).', {
            actual: actualMask,
            expected: expectedMask
          }));
        }
      } else {
        const patch = await reader.setModulesEnabled(changes);
        if (token !== state.preview.token) return;
        const data = state.deviceData.gp180;
        data.activeSlot = Number.isInteger(patch.slot) ? patch.slot : data.activeSlot;
        data.activeName = patch.name || data.activeName;
        data.activePatch = patch;
        data.patchError = null;
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        data.readAt = Date.now();
        if (Number.isInteger(data.activeSlot)) state.currentPreset.gp180 = data.activeSlot;
        applyDisplayedPatch('gp180', true);

        const actualMask = currentPatchMask('gp180');
        if (actualMask != null && (actualMask & 0xfff) !== (expectedMask & 0xfff)) {
          throw new Error(t('El GP-180 no confirmó el estado de los bloques (se releyó {actual} y se esperaba {expected}).', {
            actual: actualMask,
            expected: expectedMask
          }));
        }
      }
    } catch (error) {
      if (token === state.preview.token) {
        state.preview.error = readErrorText(error);
        setLibraryNotice(t('No se pudo aplicar el cambio en el pedal: {error}', { error: state.preview.error }));
      }
    } finally {
      if (reader) {
        try { reader.close(); } catch (error) { /* noop */ }
      }
      if (token === state.preview.token) {
        state.preview.active = false;
        state.preview.kind = null;
        state.preview.family = null;
        state.preview.slot = null;
        state.preview.reader = null;
        renderAll();
        if (els.midiDialog.open) renderMidiDialog();
      }
    }
  }

  function applyModuleStates(family, changes, kind) {
    return enqueueIo(() => applyModuleStatesNow(family, changes, kind));
  }

  async function applyModelStateNow(family, moduleId, targetKey) {
    if (!READERS || state.read.active || state.preview.active) return;
    const target = completeMidiDevices().find((device) => device.family === family);
    const mod = state.modules.find((item) => item.id === moduleId);
    if (!target || !mod || !mod.real) return;

    const fxid = Number(targetKey);
    if (!Number.isInteger(fxid) || !findCatalogEntry(family, mod.type, fxid).model) {
      setLibraryNotice(t('El modelo seleccionado no está disponible para este bloque.'));
      return;
    }

    const token = ++state.preview.token;
    state.preview.active = true;
    state.preview.kind = 'model';
    state.preview.family = family;
    state.preview.slot = Number.isInteger(state.deviceData[family].activeSlot)
      ? state.deviceData[family].activeSlot
      : null;
    state.preview.error = null;
    setLibraryNotice(null);
    renderAll();

    let reader = null;
    try {
      reader = family === 'gp5'
        ? new READERS.Gp5Reader(target.input, target.output)
        : new READERS.Gp180Reader(target.input, target.output);
      state.preview.reader = reader;

      if (family === 'gp5') {
        const result = await reader.setModuleModel(mod.storageIndex, fxid);
        if (token !== state.preview.token) return;
        const data = state.deviceData.gp5;
        const chainWarning = (result.warnings || []).find((warning) => /Cadena|Patch activo GP-5/i.test(warning));
        data.activeSlot = Number.isInteger(result.activeSlot) ? result.activeSlot : data.activeSlot;
        data.activeName = data.names && Number.isInteger(data.activeSlot) ? data.names[data.activeSlot] : data.activeName;
        data.activePatch = result.patch || null;
        data.patchError = result.patch ? null : (chainWarning || t('No se pudo leer la cadena después de cambiar el modelo.'));
        data.warnings = result.warnings || [];
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        data.readAt = Date.now();
        if (Number.isInteger(data.activeSlot)) state.currentPreset.gp5 = data.activeSlot;
        applyDisplayedPatch('gp5', true);
      } else {
        const patch = await reader.setModuleModel(mod.storageIndex, fxid);
        if (token !== state.preview.token) return;
        const data = state.deviceData.gp180;
        data.activeSlot = Number.isInteger(patch.slot) ? patch.slot : data.activeSlot;
        data.activeName = patch.name || data.activeName;
        data.activePatch = patch;
        data.patchError = null;
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        data.readAt = Date.now();
        if (Number.isInteger(data.activeSlot)) state.currentPreset.gp180 = data.activeSlot;
        applyDisplayedPatch('gp180', true);
      }

      const current = state.modules.find((item) => item.storageIndex === mod.storageIndex);
      if (!current || String(current.modelKey) !== String(fxid)) {
        throw new Error(t('El pedal no confirmó el nuevo modelo del bloque.'));
      }
    } catch (error) {
      if (token === state.preview.token) {
        state.preview.error = readErrorText(error);
        setLibraryNotice(t('No se pudo cambiar el modelo: {error}', { error: state.preview.error }));
      }
    } finally {
      if (reader) {
        try { reader.close(); } catch (error) { /* noop */ }
      }
      if (token === state.preview.token) {
        state.preview.active = false;
        state.preview.kind = null;
        state.preview.family = null;
        state.preview.slot = null;
        state.preview.reader = null;
        renderAll();
        if (els.midiDialog.open) renderMidiDialog();
      }
    }
  }

  function applyModelState(family, moduleId, targetKey) {
    return enqueueIo(() => applyModelStateNow(family, moduleId, targetKey));
  }

  async function applyChainOrderNow(family, order) {
    if (!READERS || state.read.active || state.preview.active) return;
    if (family !== 'gp180') return;
    const target = completeMidiDevices().find((device) => device.family === family);
    if (!target || !Array.isArray(order) || order.length !== 12) return;
    const seen = new Set();
    if (order.some((index) => !Number.isInteger(index) || index < 0 || index > 11 || seen.has(index) || !seen.add(index))) {
      return;
    }
    if (state.modules.length !== 12 || sameBytes(order, state.modules.map((mod) => mod.storageIndex))) return;

    const token = ++state.preview.token;
    state.preview.active = true;
    state.preview.kind = 'order';
    state.preview.family = family;
    state.preview.slot = Number.isInteger(state.deviceData[family].activeSlot)
      ? state.deviceData[family].activeSlot
      : null;
    state.preview.error = null;
    setLibraryNotice(null);
    renderAll();

    let reader = null;
    try {
      reader = new READERS.Gp180Reader(target.input, target.output);
      state.preview.reader = reader;
      const patch = await reader.setChainOrder(order);
      if (token !== state.preview.token) return;

      const data = state.deviceData.gp180;
      data.activeSlot = Number.isInteger(patch.slot) ? patch.slot : data.activeSlot;
      data.activeName = patch.name || data.activeName;
      data.activePatch = patch;
      data.patchError = null;
      data.previewPatch = null;
      data.previewSlot = null;
      data.error = null;
      data.readAt = Date.now();
      if (Number.isInteger(data.activeSlot)) state.currentPreset.gp180 = data.activeSlot;
      applyDisplayedPatch('gp180', true);

      const actual = state.modules.map((mod) => mod.storageIndex);
      if (!sameBytes(actual, order)) {
        throw new Error(t('El pedal no confirmó el nuevo orden de los bloques.'));
      }
    } catch (error) {
      if (token === state.preview.token) {
        state.preview.error = readErrorText(error);
        setLibraryNotice(t('No se pudo mover el bloque: {error}', { error: state.preview.error }));
      }
    } finally {
      if (reader) {
        try { reader.close(); } catch (error) { /* noop */ }
      }
      if (token === state.preview.token) {
        state.preview.active = false;
        state.preview.kind = null;
        state.preview.family = null;
        state.preview.slot = null;
        state.preview.reader = null;
        renderAll();
        if (els.midiDialog.open) renderMidiDialog();
      }
    }
  }

  function applyChainOrder(family, order) {
    return enqueueIo(() => applyChainOrderNow(family, order));
  }

  async function applyParameterStateNow(family, moduleId, paramKey, value) {
    if (!READERS || state.read.active || state.preview.active) return;
    const target = completeMidiDevices().find((device) => device.family === family);
    const mod = state.modules.find((item) => item.id === moduleId);
    if (!target || !mod || !mod.real) return;

    const def = mod.paramDefs.find((item) => item.key === paramKey);
    if (!def) return;
    const next = snapParamValue(def, value);

    const token = ++state.preview.token;
    state.preview.active = true;
    state.preview.kind = 'param';
    state.preview.family = family;
    state.preview.slot = Number.isInteger(state.deviceData[family].activeSlot)
      ? state.deviceData[family].activeSlot
      : null;
    state.preview.error = null;
    setLibraryNotice(null);
    renderAll();

    let reader = null;
    try {
      reader = family === 'gp5'
        ? new READERS.Gp5Reader(target.input, target.output)
        : new READERS.Gp180Reader(target.input, target.output);
      state.preview.reader = reader;

      if (family === 'gp5') {
        const result = await reader.setParameter(mod.storageIndex, def.deviceIndex, next);
        if (token !== state.preview.token) return;
        const data = state.deviceData.gp5;
        const chainWarning = (result.warnings || []).find((warning) => /Cadena|Patch activo GP-5/i.test(warning));
        data.activeSlot = Number.isInteger(result.activeSlot) ? result.activeSlot : data.activeSlot;
        data.activeName = data.names && Number.isInteger(data.activeSlot) ? data.names[data.activeSlot] : data.activeName;
        data.activePatch = result.patch || null;
        data.patchError = result.patch ? null : (chainWarning || t('No se pudo leer la cadena después de cambiar el parámetro.'));
        data.warnings = result.warnings || [];
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        data.readAt = Date.now();
        if (Number.isInteger(data.activeSlot)) state.currentPreset.gp5 = data.activeSlot;
        applyDisplayedPatch('gp5', true);
      } else {
        const patch = await reader.setParameter(mod.storageIndex, def.deviceIndex, next, Number(mod.modelKey));
        if (token !== state.preview.token) return;
        const data = state.deviceData.gp180;
        data.activeSlot = Number.isInteger(patch.slot) ? patch.slot : data.activeSlot;
        data.activeName = patch.name || data.activeName;
        data.activePatch = patch;
        data.patchError = null;
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        data.readAt = Date.now();
        if (Number.isInteger(data.activeSlot)) state.currentPreset.gp180 = data.activeSlot;
        applyDisplayedPatch('gp180', true);
      }

      const current = state.modules.find((item) => item.storageIndex === mod.storageIndex);
      const actual = current ? Number(current.params[paramKey]) : NaN;
      const tolerance = Math.max(0.05, Math.abs(def.step || 1) * 0.5);
      if (!Number.isFinite(actual) || Math.abs(actual - next) > tolerance) {
        throw new Error(t('El pedal no confirmó el nuevo valor del parámetro.'));
      }
    } catch (error) {
      if (token === state.preview.token) {
        state.preview.error = readErrorText(error);
        setLibraryNotice(t('No se pudo cambiar el parámetro: {error}', { error: state.preview.error }));
      }
    } finally {
      if (reader) {
        try { reader.close(); } catch (error) { /* noop */ }
      }
      if (token === state.preview.token) {
        state.preview.active = false;
        state.preview.kind = null;
        state.preview.family = null;
        state.preview.slot = null;
        state.preview.reader = null;
        renderAll();
        if (els.midiDialog.open) renderMidiDialog();
      }
    }
  }

  function applyParameterState(family, moduleId, paramKey, value) {
    return enqueueIo(() => applyParameterStateNow(family, moduleId, paramKey, value));
  }

  async function loadPreset(index) {
    const family = state.deviceKey;
    const device = currentDevice();
    const data = state.deviceData[family];
    if (!data.names || !data.names.length) return;
    if (state.read.active || state.preview.active) return;

    const count = device.patchCount;
    const wrapped = ((index % count) + count) % count;
    if (Number.isInteger(data.activeSlot) && wrapped === data.activeSlot) return;

    await selectPresetOnPedal(family, wrapped);
  }

  function canEditBypass() {
    return state.midi.status === 'connected'
      && !state.read.active
      && !state.preview.active
      && Boolean(state.deviceData[state.deviceKey].activePatch);
  }

  function canReorderBlocks() {
    return state.deviceKey === 'gp180' && canEditBypass();
  }

  function toggleBypass(moduleId) {
    const mod = state.modules.find((item) => item.id === moduleId);
    if (!mod) return;

    if (!mod.real) {
      mod.active = !mod.active;
      renderChain();
      renderDeck();
      renderLCD();
      return;
    }

    if (!canEditBypass()) return;
    return applyModuleStates(state.deviceKey, [
      { index: mod.storageIndex, on: !mod.active }
    ], 'effect');
  }

  function setModel(modelKey, moduleId) {
    const mod = moduleId
      ? state.modules.find((item) => item.id === moduleId)
      : selectedModule();
    if (!mod) return;

    if (!mod.real) {
      const effect = effectTypes[mod.type];
      if (!effect.models[modelKey]) return;
      mod.modelKey = modelKey;
      renderChain();
      renderDeck();
      renderLCD();
      return;
    }

    if (!canEditBypass()) return;
    const fxid = Number(modelKey);
    if (!Number.isInteger(fxid) || !findCatalogEntry(state.deviceKey, mod.type, fxid).model) return;
    if (String(mod.modelKey) === String(fxid)) return;
    if (state.deviceKey === 'gp180' && !dspOptionAllowed(state.deviceKey, mod, modelKey)) {
      setLibraryNotice(t('Ese modelo superaría el 100% de DSP estimado con la cadena actual.'));
      return;
    }
    return applyModelState(state.deviceKey, mod.id, modelKey);
  }

  function renderModelDialogOptions() {
    const mod = state.modules.find((item) => item.id === state.modelDialogModuleId);
    if (!mod || !mod.real) {
      closeModelDialog();
      return;
    }

    const options = modelOptions(state.deviceKey, mod.type);
    const query = String(els.modelSearch.value || '').trim().toLowerCase();
    const visible = options.filter((option) => !query || option.name.toLowerCase().includes(query));
    const dspSuffix = state.deviceKey === 'gp180'
      ? ' · ' + t('DSP ≈ {value}', { value: formatDspPercent(dspCurrentEstimate(state.deviceKey)) })
      : '';
    els.modelDialogTitle.textContent = t('Elegir modelo · {label}', { label: mod.label });
    els.modelDialogContext.textContent = t('Bloque {label} · actual {model} · {visible} de {total} opciones', {
      label: mod.label,
      model: mod.modelName,
      visible: visible.length,
      total: options.length
    }) + dspSuffix;
    els.modelList.innerHTML = visible.length
      ? visible.map((option) => {
        const current = String(option.key) === String(mod.modelKey);
        const blocked = state.deviceKey === 'gp180' && !dspOptionAllowed(state.deviceKey, mod, option.key);
        const estimate = state.deviceKey === 'gp180'
          ? dspEstimateWithCandidate(state.deviceKey, mod, option.key)
          : null;
        const reason = blocked
          ? t('Este modelo superaría el 100% de DSP estimado con la cadena actual.')
          : (estimate == null ? '' : t('DSP estimado ≈ {value}.', { value: formatDspPercent(estimate) }));
        const classes = ['model-option'];
        if (current) classes.push('is-current');
        if (blocked) classes.push('is-disabled');
        return [
          '<button type="button" class="' + classes.join(' ') + '" data-model-key="' + escapeHtml(option.key) + '" role="option" aria-selected="' + String(current) + '"'
            + (blocked ? ' disabled aria-disabled="true"' : '') + (reason ? ' title="' + escapeHtml(reason) + '"' : '') + '>',
          '  <span>' + escapeHtml(option.name) + '</span>',
          blocked
            ? '  <span class="model-option-tag is-blocked">' + escapeHtml(t('DSP INSUF.')) + '</span>'
            : (current ? '  <span class="model-option-tag">' + escapeHtml(t('ACTUAL')) + '</span>' : ''),
          '</button>'
        ].join('');
      }).join('')
      : '<div class="model-list-empty">' + escapeHtml(t('No hay modelos que coincidan con esa búsqueda.')) + '</div>';
  }

  function openModelDialog(moduleId) {
    if (!els.modelDialog || !canEditBypass()) return;
    const mod = state.modules.find((item) => item.id === moduleId);
    if (!mod || !mod.real) return;
    state.modelDialogModuleId = moduleId;
    els.modelSearch.value = '';
    renderModelDialogOptions();
    if (!els.modelDialog.open && typeof els.modelDialog.showModal === 'function') {
      els.modelDialog.showModal();
    }
    if (els.modelSearch) els.modelSearch.focus();
  }

  function closeModelDialog() {
    if (!els.modelDialog) return;
    if (els.modelDialog.open) els.modelDialog.close();
    state.modelDialogModuleId = null;
  }

  function chooseModelFromDialog(modelKey) {
    const moduleId = state.modelDialogModuleId;
    closeModelDialog();
    if (!moduleId) return;
    const mod = state.modules.find((item) => item.id === moduleId);
    if (!mod || String(mod.modelKey) === String(modelKey)) return;
    setModel(modelKey, moduleId);
  }

  function moveSelected(direction) {
    const index = selectedModuleIndex();
    if (index < 0) return;
    const target = index + direction;
    if (target < 0 || target >= state.modules.length) return;

    if (state.modules.some((module) => module.real)) {
      if (!canReorderBlocks()) return;
      const order = state.modules.map((module) => module.storageIndex);
      if (order.length !== 12) return;
      const moved = order.splice(index, 1)[0];
      order.splice(target, 0, moved);
      applyChainOrder(state.deviceKey, order);
      return;
    }

    const copy = state.modules.slice();
    const moved = copy.splice(index, 1)[0];
    copy.splice(target, 0, moved);
    state.modules = copy;

    renderChain();
    renderDeck();
    renderLCD();
  }

  function onSceneClick(index) {
    if (!Number.isInteger(index) || index < 1 || index > SCENE_COUNT) return;
    if (state.read.active || state.preview.active) return;
    const family = state.deviceKey;
    if (!state.deviceData[family].activePatch) return;
    const slot = displayedSlot(family);
    if (!Number.isInteger(slot)) return;

    const scene = getLocalScene(family, slot, index);
    if (!scene) {
      captureScene(index);
      return;
    }
    recallScene(index, scene);
  }

  function captureScene(index) {
    const family = state.deviceKey;
    const slot = displayedSlot(family);
    if (!Number.isInteger(slot) || !state.deviceData[family].activePatch) return;
    const mask = currentPatchMask(family);
    if (mask == null) return;

    setLocalScene(family, slot, index, {
      mask: mask >>> 0,
      capturedAt: new Date().toISOString()
    });
    if (!saveSceneStore()) {
      console.warn('GP SERIE STUDIO: no se pudieron guardar las escenas en localStorage.');
    }
    renderAll();
  }

  function deleteScene(index) {
    const family = state.deviceKey;
    const slot = displayedSlot(family);
    if (!Number.isInteger(slot)) return;
    if (!window.confirm(t('¿Borrar la escena local {index} del preset {slot}?', {
      index: index,
      slot: padPresetNumber(currentDevice(), slot)
    }))) return;
    clearLocalScene(family, slot, index);
    saveSceneStore();
    renderAll();
  }

  function recallScene(index, scene) {
    if (!scene || state.read.active || state.preview.active) return;
    const family = state.deviceKey;
    const bits = SCENE_BITS[family] || 10;
    const changes = [];
    for (let i = 0; i < bits; i++) {
      changes.push({ index: i, on: Boolean((scene.mask >>> i) & 1) });
    }
    return applyModuleStates(family, changes, 'scene');
  }

  let sceneHintTimer = null;

  function flashSceneHint(text) {
    if (!els.scenesHint) return;
    els.scenesHint.textContent = text;
    if (sceneHintTimer) clearTimeout(sceneHintTimer);
    sceneHintTimer = setTimeout(() => {
      sceneHintTimer = null;
      renderScenes();
    }, 2400);
  }

  function exportScenes() {
    const payload = {
      format: 'gp-studio-scenes',
      version: 1,
      app: 'GP SERIE STUDIO',
      appVersion: DATA.version || '1.8.0',
      exportedAt: new Date().toISOString(),
      scenes: state.scenes
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gp_studio_escenas_' + stamp + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    flashSceneHint(t('escenas exportadas'));
  }

  function normalizeImportedScenes(raw) {
    if (!raw || typeof raw !== 'object') throw new Error(t('archivo JSON vacío o inválido.'));
    if (raw.format === 'gp5-studio-v1-editor-data' && (!raw.device || raw.device === 'GP-5')) {
      return sanitizeSceneStore({ version: 1, gp5: raw.scenes || {}, gp180: {} });
    }
    if (raw.format === 'gp-studio-scenes') {
      return sanitizeSceneStore(raw.scenes || raw);
    }
    if (raw.scenes && typeof raw.scenes === 'object' && (raw.scenes.gp5 || raw.scenes.gp180)) {
      return sanitizeSceneStore(raw.scenes);
    }
    if (raw.gp5 || raw.gp180) return sanitizeSceneStore(raw);
    throw new Error(t('el archivo no contiene escenas de GP SERIE STUDIO compatibles.'));
  }

  function countScenes(store) {
    let count = 0;
    ['gp5', 'gp180'].forEach((family) => {
      Object.values(store[family] || {}).forEach((bucket) => {
        count += Object.keys(bucket || {}).length;
      });
    });
    return count;
  }

  async function importSceneFile(file) {
    try {
      const raw = JSON.parse(await file.text());
      const imported = normalizeImportedScenes(raw);
      const count = countScenes(imported);
      if (!window.confirm(t('Esto reemplazará todas las escenas locales actuales por {count} escena(s). ¿Continuar?', { count: count }))) return;

      state.scenes = imported;
      saveSceneStore();
      renderAll();
      flashSceneHint(t('escenas importadas'));
    } catch (error) {
      window.alert(t('No se pudieron importar las escenas: {error}', { error: readErrorText(error) }));
    }
  }

  /* ------------------------------------------------------------
     Perillas
     ------------------------------------------------------------ */

  function createKnob(def, initialValue, onChange, options) {
    const readOnly = Boolean(options && options.readOnly);
    const raw = Boolean(options && options.raw);
    const variant = options && options.variant === 'fader' ? 'fader' : 'knob';
    const onCommit = options && typeof options.onCommit === 'function' ? options.onCommit : null;
    const initial = raw ? Number(initialValue) : snapParamValue(def, initialValue);
    const current = { value: Number.isFinite(raw ? initial : initial) ? initial : 0 };
    let lastCommitted = current.value;

    const root = document.createElement('div');
    root.className = 'knob' + (variant === 'fader' ? ' is-fader' : '') + (readOnly ? ' is-readonly' : '');
    const sliderAttrs = 'role="slider" tabindex="' + (readOnly ? '-1' : '0') + '" aria-label="' + def.label + '" aria-disabled="' + String(readOnly) + '" aria-valuemin="' + def.min + '" aria-valuemax="' + def.max + '" aria-valuenow="' + current.value + '"' + (variant === 'fader' ? ' aria-orientation="vertical"' : '');
    const dialMarkup = variant === 'fader'
      ? '<div class="knob-dial fader-dial" ' + sliderAttrs + '><span class="fader-track"></span><span class="fader-fill"></span><span class="fader-thumb"></span></div>'
      : '<div class="knob-dial" ' + sliderAttrs + '><span class="knob-marker"></span></div>';
    root.innerHTML = [
      '<div class="knob-value"><span>' + formatParamValue(def, current.value) + '</span></div>',
      dialMarkup,
      '<div class="knob-label">' + def.label + '</div>'
    ].join('');

    const dial = root.querySelector('.knob-dial');
    const valueEl = root.querySelector('.knob-value span');

    function paint(value) {
      const t = (value - def.min) / (def.max - def.min || 1);
      const level = Math.max(0, Math.min(1, t));
      const angle = -135 + level * 270;
      dial.style.setProperty('--angle', angle.toFixed(2) + 'deg');
      dial.style.setProperty('--level', level.toFixed(4));
      dial.setAttribute('aria-valuenow', value);
      dial.setAttribute('aria-valuetext', formatParamValue(def, value));
      valueEl.textContent = formatParamValue(def, value);
    }

    function setValue(value, notify) {
      const next = snapParamValue(def, value);
      if (next === current.value) return;
      current.value = next;
      paint(next);
      if (notify && typeof onChange === 'function') onChange(next);
    }

    function notifyCommit() {
      if (!onCommit || readOnly) return;
      if (current.value === lastCommitted) return;
      lastCommitted = current.value;
      onCommit(current.value);
    }

    paint(current.value);

    dial.addEventListener('pointerdown', (event) => {
      if (readOnly) return;
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      event.preventDefault();

      const range = def.max - def.min;
      let pixelsForFullRange = 190;
      if (variant === 'fader') {
        const rect = dial.getBoundingClientRect();
        pixelsForFullRange = Math.max(60, rect.height);
        if (rect.height > 0) {
          const ratio = 1 - Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
          setValue(def.min + ratio * range, true);
        }
      }
      const startY = event.clientY;
      const startValue = current.value;

      try { dial.setPointerCapture(event.pointerId); } catch (error) { /* noop */ }
      dial.classList.add('is-dragging');

      const move = (moveEvent) => {
        const delta = ((startY - moveEvent.clientY) / pixelsForFullRange) * range;
        setValue(startValue + delta, true);
      };

      const up = (upEvent) => {
        dial.removeEventListener('pointermove', move);
        dial.removeEventListener('pointerup', up);
        dial.removeEventListener('pointercancel', up);
        dial.classList.remove('is-dragging');
        try { dial.releasePointerCapture(event.pointerId); } catch (error) { /* noop */ }
        if (!upEvent || upEvent.type === 'pointerup') notifyCommit();
      };

      dial.addEventListener('pointermove', move);
      dial.addEventListener('pointerup', up);
      dial.addEventListener('pointercancel', up);
    });

    dial.addEventListener('keydown', (event) => {
      if (readOnly) return;
      const step = def.step || 1;
      let next = current.value;
      let handled = true;

      switch (event.key) {
        case 'ArrowUp':
        case 'ArrowRight':
          next += step;
          break;
        case 'ArrowDown':
        case 'ArrowLeft':
          next -= step;
          break;
        case 'PageUp':
          next += step * 10;
          break;
        case 'PageDown':
          next -= step * 10;
          break;
        case 'Home':
          next = def.min;
          break;
        case 'End':
          next = def.max;
          break;
        default:
          handled = false;
      }

      if (!handled) return;
      event.preventDefault();
      const before = current.value;
      setValue(next, true);
      if (current.value !== before) notifyCommit();
    });

    dial.addEventListener('dblclick', (event) => {
      if (readOnly || !Number.isFinite(Number(def.value))) return;
      event.preventDefault();
      const before = current.value;
      setValue(def.value, true);
      if (current.value !== before) notifyCommit();
    });

    return root;
  }

  /* ------------------------------------------------------------
     Drag & drop
     ------------------------------------------------------------ */

  function clearDrag() {
    state.draggingId = null;
    els.chain.querySelectorAll('.pedal.is-dragging, .pedal.is-drop-target').forEach((pedal) => {
      pedal.classList.remove('is-dragging', 'is-drop-target');
    });
  }

  function bindDragAndDrop() {
    els.chain.addEventListener('dragstart', (event) => {
      const pedal = event.target.closest('.pedal');
      if (!pedal) return;

      state.draggingId = pedal.dataset.moduleId;
      try {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', state.draggingId);
      } catch (error) { /* noop */ }

      requestAnimationFrame(() => pedal.classList.add('is-dragging'));
    });

    els.chain.addEventListener('dragover', (event) => {
      if (!state.draggingId) return;
      event.preventDefault();

      const target = event.target.closest('.pedal:not(.is-dragging)');
      els.chain.querySelectorAll('.pedal.is-drop-target').forEach((pedal) => {
        if (pedal !== target) pedal.classList.remove('is-drop-target');
      });
      if (target) target.classList.add('is-drop-target');
    });

    els.chain.addEventListener('drop', (event) => {
      if (!state.draggingId) return;
      event.preventDefault();

      const draggingId = state.draggingId;
      const target = event.target.closest('.pedal:not(.is-dragging)');
      const targetId = target ? target.dataset.moduleId : null;
      const oldIndex = state.modules.findIndex((mod) => mod.id === draggingId);
      if (oldIndex < 0) {
        clearDrag();
        return;
      }

      const copy = state.modules.slice();
      const moved = copy.splice(oldIndex, 1)[0];

      let newIndex;
      if (!targetId) {
        newIndex = copy.length;
      } else {
        const targetIndex = copy.findIndex((mod) => mod.id === targetId);
        newIndex = targetIndex < 0 ? copy.length : targetIndex;
      }
      copy.splice(newIndex, 0, moved);

      state.modules = copy;
      state.selectedModuleId = moved.id;
      clearDrag();
      renderChain();
      renderDeck();
      renderLCD();
    });

    els.chain.addEventListener('dragend', clearDrag);
  }

  /* ------------------------------------------------------------
     Drawers y modal
     ------------------------------------------------------------ */

  function setNavActive(action) {
    document.querySelectorAll('.top-nav .nav-btn').forEach((button) => {
      const active = button.dataset.action === action;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  }

  function closeDrawers(restoreFocus) {
    const trigger = state.drawerTrigger;
    state.openDrawer = null;

    [els.libraryDrawer, els.ideasDrawer, els.settingsDrawer].forEach((drawer) => {
      if (!drawer) return;
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
    });

    els.backdrop.hidden = true;
    document.body.classList.remove('is-locked');
    setNavActive('view-rig');

    if (restoreFocus !== false && trigger && document.contains(trigger)) {
      trigger.focus();
    }
    state.drawerTrigger = null;
  }

  function setSettingsTab(tab) {
    const allowed = ['background', 'theme', 'language', 'help'];
    const next = allowed.includes(tab) ? tab : 'background';
    state.settingsTab = next;
    els.settingsTabs.forEach((button) => {
      const active = button.dataset.settingsTab === next;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    els.settingsPanels.forEach((panel) => {
      const active = panel.dataset.settingsPanel === next;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
  }

  function openHelpDialog() {
    if (!els.helpDialog) return;
    if (els.helpBody) els.helpBody.scrollTop = 0;
    if (!els.helpDialog.open && typeof els.helpDialog.showModal === 'function') {
      els.helpDialog.showModal();
    }
    if (els.helpCloseX) els.helpCloseX.focus();
  }

  function closeHelpDialog() {
    if (els.helpDialog && els.helpDialog.open) els.helpDialog.close();
  }

  function openDrawer(kind) {
    if (!['library', 'ideas', 'settings'].includes(kind)) return;

    const trigger = document.activeElement;
    closeDrawers(false);
    state.openDrawer = kind;
    state.drawerTrigger = trigger;

    const drawers = {
      library: els.libraryDrawer,
      ideas: els.ideasDrawer,
      settings: els.settingsDrawer
    };
    const drawer = drawers[kind];
    if (!drawer) return;
    els.backdrop.hidden = false;
    document.body.classList.add('is-locked');
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    setNavActive('open-' + kind);

    if (kind === 'library') {
      renderLibrary();
      requestAnimationFrame(() => {
        if (!els.presetSearch.disabled) els.presetSearch.focus();
      });
    } else if (kind === 'settings') {
      setSettingsTab(state.settingsTab);
      if (window.GP_STUDIO_APPEARANCE && typeof window.GP_STUDIO_APPEARANCE.sync === 'function') {
        window.GP_STUDIO_APPEARANCE.sync();
      }
      requestAnimationFrame(() => {
        const activeTab = drawer.querySelector('.settings-tab.is-active') || drawer.querySelector('[data-close-drawer]');
        if (activeTab) activeTab.focus();
      });
    } else {
      requestAnimationFrame(() => {
        const closeButton = drawer.querySelector('[data-close-drawer]');
        if (closeButton) closeButton.focus();
      });
    }
  }

  function openAbout() {
    closeDrawers();
    if (els.aboutDialog && typeof els.aboutDialog.showModal === 'function') {
      els.aboutDialog.showModal();
    }
  }

  /* ------------------------------------------------------------
     Detección MIDI (WebMIDI)
     ------------------------------------------------------------ */

  function familyForPortName(name) {
    const label = String(name || '');
    if (/gp[- ]?180(?!\d)/i.test(label)) return 'gp180';
    if (/gp[- ]?5(?!\d)/i.test(label)) return 'gp5';
    return null;
  }

  function isPortConnected(port) {
    return Boolean(port) && port.state !== 'disconnected';
  }

  function completeMidiDevices() {
    return state.midi.devices.filter((device) => device.complete);
  }

  function isFamilyDetected(family) {
    return completeMidiDevices().some((device) => device.family === family);
  }

  function scanMidiPorts() {
    const access = state.midi.access;
    if (!access) return null;

    const inputs = Array.from(access.inputs.values()).filter(isPortConnected);
    const outputs = Array.from(access.outputs.values()).filter(isPortConnected);
    state.midi.inputs = inputs;
    state.midi.outputs = outputs;
    installMidiMonitorHooks(inputs, outputs);

    const found = [];
    ['gp5', 'gp180'].forEach((family) => {
      const familyInputs = inputs.filter((port) => familyForPortName(port.name) === family);
      const familyOutputs = outputs.filter((port) => familyForPortName(port.name) === family);
      if (familyInputs.length || familyOutputs.length) {
        found.push({
          family: family,
          label: devices[family].name,
          input: familyInputs[0] || null,
          output: familyOutputs[0] || null,
          complete: Boolean(familyInputs.length && familyOutputs.length)
        });
      }
    });

    state.midi.devices = found;
    const complete = found.filter((device) => device.complete);

    if (complete.length) {
      state.midi.status = 'connected';

      if (!complete.some((device) => device.family === state.deviceKey)) {
        state.deviceKey = complete[0].family;
        state.scene = 0;
        applyDisplayedPatch(state.deviceKey);
      }
    } else if (found.length) {
      state.midi.status = 'partial';
    } else {
      state.midi.status = 'no-device';
    }

    if (!complete.length && !state.read.active && !state.preview.active) {
      resetDeviceData();
      setLibraryNotice(null);
      applyDisplayedPatch(state.deviceKey);
    }

    renderAll();
    if (els.midiDialog.open) renderMidiDialog();
    return found;
  }

  async function connectMidi() {
    if (state.midi.status === 'requesting') return;

    if (!state.midi.supported) {
      state.midi.status = 'unsupported';
      renderConnectionUI();
      openMidiDialog();
      return;
    }

    state.midi.status = 'requesting';
    state.midi.error = null;
    renderConnectionUI();

    try {
      const access = await navigator.requestMIDIAccess({ sysex: true });
      state.midi.access = access;
      access.onstatechange = handleMidiStateChange;
      clearMonitorEntries();
      scanMidiPorts();
      openMidiDialog();
      readDetectedDevices();
    } catch (error) {
      state.midi.access = null;
      state.midi.devices = [];
      state.midi.inputs = [];
      state.midi.outputs = [];
      state.midi.error = error && error.message ? error.message : String(error);
      state.midi.status = error && (error.name === 'SecurityError' || error.name === 'NotAllowedError')
        ? 'denied'
        : 'error';
      renderConnectionUI();
      openMidiDialog();
    }
  }

  function handleMidiButton() {
    if (state.midi.status === 'requesting') return;

    if (state.midi.access) {
      scanMidiPorts();
      openMidiDialog();
      if (!state.read.active && completeMidiDevices().some((device) => !state.deviceData[device.family].names)) {
        readDetectedDevices();
      }
      return;
    }

    if (!state.midi.supported) {
      openMidiDialog();
      return;
    }

    connectMidi();
  }

  function handleMidiStateChange() {
    if (!state.midi.access) return;
    scanMidiPorts();
    if (!state.read.active && completeMidiDevices().some((device) => !state.deviceData[device.family].names)) {
      readDetectedDevices();
    }
  }

  function disconnectMidiAccess() {
    if (state.midi.access) {
      try {
        state.midi.access.onstatechange = null;
      } catch (error) { /* noop */ }
    }

    state.read.token += 1;
    if (state.read.reader) {
      try { state.read.reader.close(); } catch (error) { /* noop */ }
    }
    state.read.active = false;
    state.read.currentFamily = null;
    state.read.reader = null;
    state.read.error = null;

    state.preview.token += 1;
    if (state.preview.reader) {
      try { state.preview.reader.close(); } catch (error) { /* noop */ }
    }
    state.preview.active = false;
    state.preview.kind = null;
    state.preview.family = null;
    state.preview.slot = null;
    state.preview.reader = null;
    state.preview.error = null;

    resetDeviceData();
    setLibraryNotice(null);

    state.midi.access = null;
    state.midi.devices = [];
    state.midi.inputs = [];
    state.midi.outputs = [];
    state.midi.error = null;
    state.midi.status = state.midi.supported ? 'idle' : 'unsupported';
    clearMonitorEntries();
    applyDisplayedPatch(state.deviceKey);

    renderAll();
    if (els.midiDialog.open) renderMidiDialog();
  }

  function monitorTimestamp() {
    try {
      return new Date().toLocaleTimeString(undefined, { hour12: false });
    } catch (error) {
      return new Date().toTimeString().slice(0, 8);
    }
  }

  function formatMidiHex(bytes) {
    return Array.from(bytes || [], (value) => (value & 0xff).toString(16).padStart(2, '0').toUpperCase()).join(' ');
  }

  function decodeMonitorEntry(entry) {
    const data = entry.bytes;
    if (!data.length) return { text: '', className: '' };
    if (data[0] === 0xf0 && data[data.length - 1] === 0xf7) {
      if (entry.family === 'gp5' && READERS && READERS.gp5) {
        const decoded = READERS.gp5.decodeFrame(data);
        if (decoded) {
          return {
            text: t('GP-5 · clase=0x{class} · idx={idx} · len={len} · CRC {status}', {
              class: (decoded.cls & 0xff).toString(16).padStart(2, '0'),
              idx: decoded.index,
              len: decoded.length,
              status: decoded.crcOk ? 'OK' : 'ERROR'
            }),
            className: decoded.crcOk ? 'ok' : 'bad'
          };
        }
      }
      if (entry.family === 'gp180' && READERS && READERS.gp180) {
        const frame = READERS.gp180.decodeFrame(data);
        if (frame) {
          if (frame.kind === 'control') {
            return {
              text: t('GP-180 · control tipo={type} · arg={arg} · seq={seq} · idx={idx}', {
                type: frame.type,
                arg: frame.arg,
                seq: frame.seq,
                idx: frame.index
              }),
              className: ''
            };
          }
          return {
            text: t('GP-180 · paquete total={total} · offset={offset} · seq={seq} · idx={idx}', {
              total: frame.total,
              offset: frame.offset,
              seq: frame.seq,
              idx: frame.index
            }),
            className: ''
          };
        }
        return { text: t('GP-180 · trama SysEx no reconocida'), className: 'bad' };
      }
      return { text: t('SysEx · {count} bytes', { count: data.length }), className: '' };
    }
    if ((data[0] & 0xf8) === 0xb0 && data.length >= 3) {
      return {
        text: t('CC#{cc} · canal {channel} · valor {value}', {
          cc: data[1],
          channel: (data[0] & 0x0f) + 1,
          value: data[2]
        }),
        className: ''
      };
    }
    return { text: t('MIDI · {count} bytes', { count: data.length }), className: '' };
  }

  function createMonitorLine(entry) {
    const line = document.createElement('div');
    line.className = 'monitor-line ' + (entry.direction === 'TX' ? 'tx' : 'rx');
    const decoded = decodeMonitorEntry(entry);
    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = entry.time;
    const direction = document.createElement('span');
    direction.className = 'dir';
    direction.textContent = entry.direction;
    const hex = document.createElement('span');
    hex.className = 'hex';
    hex.textContent = formatMidiHex(entry.bytes);
    const dec = document.createElement('span');
    dec.className = 'dec' + (decoded.className ? ' ' + decoded.className : '');
    dec.textContent = decoded.text;
    line.append(time, direction, hex, dec);
    return line;
  }

  function renderMonitorLog() {
    if (!els.monitorLog) return;
    els.monitorLog.textContent = '';
    if (!state.monitor.entries.length) {
      const empty = document.createElement('div');
      empty.className = 'monitor-empty';
      empty.textContent = t('Sin tráfico.');
      els.monitorLog.appendChild(empty);
      return;
    }
    const fragment = document.createDocumentFragment();
    state.monitor.entries.forEach((entry) => fragment.appendChild(createMonitorLine(entry)));
    els.monitorLog.appendChild(fragment);
    if (els.monitorAutoScroll && els.monitorAutoScroll.checked) {
      els.monitorLog.scrollTop = els.monitorLog.scrollHeight;
    }
  }

  function appendMonitorLogEntry(entry) {
    if (!els.monitorLog || !els.monitorDialog || !els.monitorDialog.open) return;
    if (els.monitorLog.firstElementChild && els.monitorLog.firstElementChild.classList.contains('monitor-empty')) {
      els.monitorLog.textContent = '';
    }
    els.monitorLog.appendChild(createMonitorLine(entry));
    while (els.monitorLog.children.length > state.monitor.max) {
      els.monitorLog.removeChild(els.monitorLog.firstElementChild);
    }
    if (els.monitorAutoScroll && els.monitorAutoScroll.checked) {
      els.monitorLog.scrollTop = els.monitorLog.scrollHeight;
    }
  }

  function recordMidiTraffic(direction, data, family) {
    const bytes = Array.from(data || [], (value) => value & 0xff);
    if (!bytes.length) return;
    const entry = {
      direction: direction === 'TX' ? 'TX' : 'RX',
      time: monitorTimestamp(),
      bytes: bytes,
      family: family || null
    };
    state.monitor.entries.push(entry);
    while (state.monitor.entries.length > state.monitor.max) state.monitor.entries.shift();
    appendMonitorLogEntry(entry);
  }

  function clearMonitorEntries() {
    state.monitor.entries.length = 0;
    if (els.monitorDialog && els.monitorDialog.open) renderMonitorLog();
  }

  function installMidiMonitorHooks(inputs, outputs) {
    (inputs || []).forEach((port) => {
      if (!port || monitoredInputs.has(port)) return;
      const family = familyForPortName(port.name);
      if (!family || typeof port.addEventListener !== 'function') return;
      try {
        port.addEventListener('midimessage', (event) => recordMidiTraffic('RX', event.data, family));
        monitoredInputs.add(port);
      } catch (error) { /* noop */ }
    });

    (outputs || []).forEach((port) => {
      if (!port || monitoredOutputs.has(port)) return;
      const family = familyForPortName(port.name);
      if (!family || typeof port.send !== 'function') return;
      const originalSend = port.send.bind(port);
      const wrappedSend = function (data, timestamp) {
        recordMidiTraffic('TX', data, family);
        if (timestamp === undefined) return originalSend(data);
        return originalSend(data, timestamp);
      };
      try {
        port.send = wrappedSend;
        monitoredOutputs.add(port);
      } catch (error) {
        try {
          Object.defineProperty(port, 'send', {
            configurable: true,
            writable: true,
            value: wrappedSend
          });
          monitoredOutputs.add(port);
        } catch (nested) { /* noop */ }
      }
    });
  }

  function updateMonitorHeader() {
    if (!els.monitorLcd || !els.lcd) return;
    const clone = els.lcd.cloneNode(true);
    clone.removeAttribute('id');
    clone.removeAttribute('role');
    clone.removeAttribute('tabindex');
    clone.removeAttribute('title');
    clone.removeAttribute('aria-label');
    clone.setAttribute('aria-hidden', 'true');
    clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    clone.querySelectorAll('[tabindex]').forEach((node) => node.removeAttribute('tabindex'));
    clone.querySelectorAll('[role]').forEach((node) => node.removeAttribute('role'));
    els.monitorLcd.replaceChildren(clone);
  }

  function openMonitorDialog() {
    if (!els.monitorDialog) return;
    els.monitorAutoScroll.checked = Boolean(state.monitor.autoScroll);
    updateMonitorHeader();
    renderMonitorLog();
    if (!els.monitorDialog.open && typeof els.monitorDialog.showModal === 'function') {
      els.monitorDialog.showModal();
    }
    if (els.monitorClose) els.monitorClose.focus();
  }

  function closeMonitorDialog() {
    if (els.monitorDialog && els.monitorDialog.open) els.monitorDialog.close();
  }

  function openMidiDialog() {
    if (state.openDrawer) closeDrawers(false);
    if (!els.midiDialog) return;

    renderMidiDialog();
    if (!els.midiDialog.open && typeof els.midiDialog.showModal === 'function') {
      els.midiDialog.showModal();
    }
  }

  function readSummaryHtml(family) {
    const data = state.deviceData[family];
    const reading = state.read.active && state.read.currentFamily === family;
    const changing = state.preview.active && state.preview.family === family;
    const parts = [];

    if (reading) {
      parts.push('<div class="midi-read-status is-busy">' + escapeHtml(t('Leyendo del {name}…', { name: devices[family].name })) + '</div>');
    } else if (changing) {
      parts.push('<div class="midi-read-status is-busy">' + escapeHtml(t('Aplicando cambio en el {name}…', { name: devices[family].name })) + '</div>');
    } else if (data.error) {
      parts.push('<div class="midi-read-status is-error">' + escapeHtml(t('Lectura: {error}', { error: data.error })) + '</div>');
    } else if (data.names) {
      const info = [t('{count} nombres', { count: data.names.length })];
      if (Number.isInteger(data.activeSlot)) info.push(t('activo {slot}', { slot: padPresetNumber(devices[family], data.activeSlot) }));
      if (data.firmware) info.push(t('firmware V{version}', { version: data.firmware }));
      if (data.activePatch) info.push(t('cadena real'));
      else if (data.patchError) info.push(t('cadena sin leer'));
      parts.push('<div class="midi-read-status is-ok">' + escapeHtml(t('Lectura real: {info}', { info: info.join(' · ') })) + '</div>');
    } else {
      parts.push('<div class="midi-read-status">' + escapeHtml(t('Lectura pendiente.')) + '</div>');
    }

    if (data.patchError) {
      parts.push('<div class="midi-read-warning">' + escapeHtml(data.patchError) + '</div>');
    }
    if (data.warnings && data.warnings.length) {
      parts.push('<div class="midi-read-warning">' + escapeHtml(data.warnings.join(' · ')) + '</div>');
    }

    return parts.join('');
  }

  function renderMidiDialog() {
    const access = state.midi.access;
    const status = state.midi.status;
    const complete = completeMidiDevices();
    let message = '';
    let tone = '';
    let html = '';
    let expectedTone = '';

    if (status === 'unsupported') {
      message = t('WebMIDI no está disponible en este navegador. Usa Chrome o Edge de escritorio y vuelve a abrir la página.');
      tone = 'error';
    } else if (status === 'requesting') {
      message = t('Esperando el permiso MIDI del navegador. Si aparece una ventana de permiso, acéptala.');
      tone = 'warn';
    } else if (status === 'connected') {
      const labels = complete.map((device) => device.label).join(' + ');
      message = t('Detectado por nombre de puerto: {labels}. Se muestran solo datos reales del pedal; la escritura no está habilitada.', { labels: labels });

      if (state.read.active) {
        message += ' ' + t('Leyendo datos del pedal; consultas de solo lectura.');
        tone = 'ok';
      } else if (state.preview.active) {
        message += ' ' + t('Aplicando un cambio en vivo en el pedal; no se escribe memoria.');
        tone = 'ok';
      } else if (state.read.error) {
        message += ' ' + state.read.error;
        tone = 'error';
      } else if (state.preview.error) {
        message += ' ' + state.preview.error;
        tone = 'error';
      } else if (complete.some((device) => state.deviceData[device.family].error)) {
        message += ' ' + t('La lectura no se completó; revisa el detalle y reintenta.');
        tone = 'warn';
      } else if (complete.some((device) => state.deviceData[device.family].names)) {
        message += ' ' + t('Lectura real: nombres, firmware, patch activo y cadena.');
        tone = 'ok';
      } else {
        message += ' ' + t('Sin lectura de datos todavía.');
        tone = 'ok';
      }
    } else if (status === 'partial') {
      message = t('Se detectó un puerto Valeton, pero falta su pareja de entrada o salida. Revisa el cable USB y vuelve a escanear.');
      tone = 'warn';
    } else if (status === 'no-device') {
      message = t('No se encontró GP-5 ni GP-180. Enciende el pedal, usa un cable USB de datos, cierra Valeton Suite y vuelve a escanear.');
      tone = 'warn';
    } else if (status === 'denied') {
      message = t('Permiso MIDI denegado. Vuelve a intentarlo y acepta el permiso de MIDI/SysEx de Chrome/Edge.');
      tone = 'error';
    } else if (status === 'error') {
      message = t('No se pudo acceder a WebMIDI') + (state.midi.error ? ': ' + state.midi.error : '.');
      tone = 'error';
    } else {
      message = t('Pulsa «Solicitar acceso MIDI» para consultar los puertos visibles en Chrome/Edge.');
    }

    if (access && access.sysexEnabled === false) {
      message += ' ' + t('Aviso: el permiso SysEx no está concedido; la detección funciona, pero la lectura puede fallar.');
    }

    expectedTone = tone;

    if (state.midi.devices.length) {
      html += state.midi.devices.map((device) => {
        const portLine = (label, port) => {
          const portName = port && port.name ? port.name : '—';
          return '<div class="midi-port-line' + (port ? '' : ' is-missing') + '">'
            + '<span class="midi-port-label">' + escapeHtml(t(label)) + '</span>'
            + '<span class="midi-port-name">' + escapeHtml(portName) + '</span>'
            + '</div>';
        };

        return '<div class="midi-device">'
          + '<div class="midi-device-head">'
          + '<span class="midi-device-name">' + escapeHtml(device.label) + '</span>'
          + '<span class="midi-badge' + (device.complete ? ' is-ok' : '') + '">' + escapeHtml(t(device.complete ? 'completo' : 'incompleto')) + '</span>'
          + '</div>'
          + portLine('Entrada', device.input)
          + portLine('Salida', device.output)
          + readSummaryHtml(device.family)
          + '</div>';
      }).join('');
    } else if (access) {
      const emptyText = status === 'no-device'
        ? t('No se encontró ningún puerto MIDI de Valeton.')
        : t('El navegador no devolvió puertos MIDI.');
      html += '<div class="midi-empty">' + escapeHtml(emptyText) + '</div>';
    }

    if (access) {
      const usedInputs = new Set(state.midi.devices.map((device) => device.input).filter(Boolean));
      const usedOutputs = new Set(state.midi.devices.map((device) => device.output).filter(Boolean));
      const others = state.midi.inputs
        .filter((port) => !usedInputs.has(port))
        .map((port) => 'IN · ' + (port.name || '(' + t('sin nombre') + ')'))
        .concat(state.midi.outputs
          .filter((port) => !usedOutputs.has(port))
          .map((port) => 'OUT · ' + (port.name || '(' + t('sin nombre') + ')')));

      if (others.length) {
        html += '<details class="midi-other"><summary>' + escapeHtml(t('Otros puertos MIDI ({count})', { count: others.length })) + '</summary><ul>'
          + others.map((line) => '<li>' + escapeHtml(line) + '</li>').join('')
          + '</ul></details>';
      }
    }

    els.midiDialogStatus.textContent = message;
    els.midiDialogStatus.className = 'midi-status' + (expectedTone ? ' is-' + expectedTone : '');
    els.midiPorts.innerHTML = html;

    els.midiDisconnect.hidden = !access;
    els.midiRescan.disabled = status === 'requesting' || !state.midi.supported;
    els.midiRead.disabled = !access || status !== 'connected' || state.read.active || state.preview.active || !complete.length;

    if (state.read.active) els.midiRead.textContent = t('Leyendo…');
    else if (state.preview.active) els.midiRead.textContent = t('Cambiando…');
    else if (complete.some((device) => state.deviceData[device.family].names)) els.midiRead.textContent = t('Leer de nuevo');
    else els.midiRead.textContent = t('Leer del pedal');

    if (status === 'requesting') els.midiRescan.textContent = t('Esperando permiso…');
    else if (access) els.midiRescan.textContent = t('Escanear de nuevo');
    else if (!state.midi.supported) els.midiRescan.textContent = t('WebMIDI no disponible');
    else if (status === 'denied' || status === 'error') els.midiRescan.textContent = t('Reintentar acceso MIDI');
    else els.midiRescan.textContent = t('Solicitar acceso MIDI');
  }

  function renderConnectionUI() {
    const status = state.midi.status;
    const complete = completeMidiDevices();
    const connected = status === 'connected';

    document.querySelectorAll('.device-chip').forEach((button) => {
      const family = button.dataset.device;
      const device = devices[family];
      const detected = complete.some((item) => item.family === family);
      const small = button.querySelector('.device-chip-copy small');

      if (small && device) {
        if (!connected) {
          small.textContent = t('sin conexión');
        } else if (!detected) {
          small.textContent = t('no detectado');
        } else if (state.read.active && state.read.currentFamily === family) {
          small.textContent = t('leyendo…');
        } else if (state.preview.active && state.preview.family === family) {
          small.textContent = t('cambiando');
        } else if (state.deviceData[family].error) {
          small.textContent = t('error');
        } else if (state.deviceData[family].activePatch) {
          small.textContent = t('leído');
        } else if (state.deviceData[family].names) {
          small.textContent = t('sin cadena');
        } else {
          small.textContent = t('detectado');
        }
      }

      button.disabled = !connected || !detected;
      button.classList.toggle('is-detected', connected && detected);
      button.classList.toggle('is-active', connected && detected && button.dataset.device === state.deviceKey);
      button.setAttribute('aria-pressed', String(connected && detected && button.dataset.device === state.deviceKey));
      button.title = (connected && detected)
        ? t('{name} conectado por MIDI', { name: device.name })
        : (connected ? t('{name} no detectado', { name: device.name }) : t('{name} sin conexión', { name: device.name }));
    });

    let pillTitle = t('CONECTAR MIDI');
    let pillDetail = 'WebMIDI';
    let pillTone = '';
    let unitTitle = t('SIN MIDI');
    let unitDetail = t('sin datos');
    let unitTone = 'idle';

    if (status === 'unsupported') {
      pillTitle = t('SIN WEBMIDI');
      pillDetail = 'Chrome/Edge';
      pillTone = 'error';
      unitTitle = t('SIN WEBMIDI');
      unitDetail = 'Chrome/Edge';
      unitTone = 'error';
    } else if (status === 'requesting') {
      pillTitle = t('PERMISO MIDI');
      pillDetail = t('esperando…');
      pillTone = 'busy';
      unitTitle = 'MIDI';
      unitDetail = t('permiso…');
      unitTone = 'busy';
    } else if (status === 'connected') {
      const labels = complete.map((device) => device.label);
      const joined = labels.join(' + ');
      const currentData = state.deviceData[state.deviceKey];
      const currentLabel = devices[state.deviceKey].name;

      if (state.read.active) {
        const readingLabel = state.read.currentFamily ? devices[state.read.currentFamily].name : t('pedal');
        pillTitle = t('LEYENDO');
        pillDetail = readingLabel;
        pillTone = 'busy';
        unitTitle = t('LEYENDO');
        unitDetail = readingLabel;
        unitTone = 'busy';
      } else if (state.preview.active) {
        const changingFamily = state.preview.family ? devices[state.preview.family].name : t('pedal');
        pillTitle = state.preview.kind === 'effect'
          ? t('CAMBIANDO EFECTO')
          : (state.preview.kind === 'model'
            ? t('CAMBIANDO MODELO')
            : (state.preview.kind === 'param'
              ? t('CAMBIANDO PARÁM.')
              : (state.preview.kind === 'order'
                ? t('MOVIENDO BLOQUE')
                : (state.preview.kind === 'scene' ? t('RECORDANDO ESCENA') : t('CAMBIANDO')))));
        pillDetail = changingFamily;
        pillTone = 'busy';
        unitTitle = pillTitle;
        unitDetail = changingFamily;
        unitTone = 'busy';
      } else if (state.read.error) {
        pillTitle = t('ERROR LECTURA');
        pillDetail = t('ver MIDI');
        pillTone = 'error';
        unitTitle = t('ERROR LECTURA');
        unitDetail = t('ver MIDI');
        unitTone = 'error';
      } else if (state.preview.error) {
        pillTitle = t('ERROR CAMBIO');
        pillDetail = t('ver biblioteca');
        pillTone = 'error';
        unitTitle = t('ERROR CAMBIO');
        unitDetail = t('sin cambios');
        unitTone = 'error';
      } else if (currentData.error) {
        pillTitle = t('ERROR LECTURA');
        pillDetail = t('ver MIDI');
        pillTone = 'error';
        unitTitle = t('ERROR LECTURA');
        unitDetail = t('ver MIDI');
        unitTone = 'error';
      } else if (currentData.activePatch) {
        pillTitle = t('{name} LEÍDO', { name: currentLabel });
        pillDetail = currentData.firmware ? 'fw ' + currentData.firmware : t('{count} nombres', { count: currentData.names.length });
        pillTone = 'ok';
        unitTitle = t('CADENA REAL');
        unitDetail = t('sin guardar');
        unitTone = 'ok';
      } else if (currentData.names) {
        pillTitle = currentLabel;
        pillDetail = t('sin cadena');
        pillTone = 'warn';
        unitTitle = t('SIN CADENA');
        unitDetail = t('nombres leídos');
        unitTone = 'warn';
      } else {
        pillTitle = labels.length > 1 ? t('2 PEDALES') : joined;
        pillDetail = labels.length > 1 ? t('detectados') : t('detectado');
        pillTone = 'ok';
        unitTitle = labels.length > 1 ? t('2 DETECTADOS') : t('{name} DETECTADO', { name: joined });
        unitDetail = t('preparando lectura');
        unitTone = 'ok';
      }
    } else if (status === 'partial') {
      pillTitle = t('PUERTO INCOMPLETO');
      pillDetail = t('revisa conexión');
      pillTone = 'warn';
      unitTitle = t('PUERTO INCOMPLETO');
      unitDetail = t('ver MIDI');
      unitTone = 'warn';
    } else if (status === 'no-device') {
      pillTitle = t('MIDI SIN PEDAL');
      pillDetail = t('0 Valeton');
      pillTone = 'warn';
      unitTitle = t('SIN PEDAL');
      unitDetail = t('MIDI listo');
      unitTone = 'warn';
    } else if (status === 'denied') {
      pillTitle = t('SIN PERMISO');
      pillDetail = t('reintentar');
      pillTone = 'error';
      unitTitle = t('SIN PERMISO');
      unitDetail = 'WebMIDI';
      unitTone = 'error';
    } else if (status === 'error') {
      pillTitle = t('ERROR MIDI');
      pillDetail = t('detalles');
      pillTone = 'error';
      unitTitle = t('ERROR MIDI');
      unitDetail = t('ver MIDI');
      unitTone = 'error';
    }

    els.midiPillTitle.textContent = pillTitle;
    els.midiPillDetail.textContent = pillDetail;
    els.midiConnectBtn.disabled = status === 'requesting';
    els.midiConnectBtn.classList.toggle('is-ok', pillTone === 'ok');
    els.midiConnectBtn.classList.toggle('is-warn', pillTone === 'warn');
    els.midiConnectBtn.classList.toggle('is-error', pillTone === 'error');
    els.midiConnectBtn.classList.toggle('is-busy', pillTone === 'busy');
    els.midiConnectBtn.title = t('MIDI: {title}. Sin escritura de memoria.', { title: pillTitle.toLowerCase() });

    els.midiUnitTitle.textContent = unitTitle;
    els.midiUnitDetail.textContent = unitDetail;
    els.midiUnitLed.className = 'status-led is-' + unitTone;
  }

  /* ------------------------------------------------------------
     Operaciones MIDI: lectura y selección
     ------------------------------------------------------------ */

  function readErrorText(error) {
    return String((error && error.message) || error || t('error desconocido'));
  }

  async function readDetectedDevicesNow() {
    if (state.read.active || state.preview.active) return;
    if (!READERS) {
      state.read.error = t('El módulo de lectura no está cargado.');
      renderAll();
      if (els.midiDialog.open) renderMidiDialog();
      return;
    }

    const targets = completeMidiDevices().slice();
    if (!targets.length) return;

    state.read.error = null;
    state.preview.error = null;
    setLibraryNotice(null);
    const token = ++state.read.token;
    state.read.active = true;
    state.read.currentFamily = null;
    targets.forEach((target) => {
      state.deviceData[target.family].error = null;
    });
    renderAll();
    if (els.midiDialog.open) renderMidiDialog();

    for (const target of targets) {
      if (token !== state.read.token) break;

      const stillConnected = state.midi.access && state.midi.devices.some((device) =>
        device.family === target.family
        && device.complete
        && device.input === target.input
        && device.output === target.output
      );
      if (!stillConnected) continue;

      state.read.currentFamily = target.family;
      renderConnectionUI();
      if (els.midiDialog.open) renderMidiDialog();

      let reader = null;
      try {
        reader = target.family === 'gp5'
          ? new READERS.Gp5Reader(target.input, target.output)
          : new READERS.Gp180Reader(target.input, target.output);
        state.read.reader = reader;
        const result = await reader.read();
        if (token !== state.read.token) break;

        const data = state.deviceData[target.family];
        const chainWarning = (result.warnings || []).find((warning) => /Cadena|Patch activo GP-(?:5|180)/i.test(warning));
        data.names = result.names || null;
        data.activeSlot = Number.isInteger(result.activeSlot) ? result.activeSlot : null;
        data.activeName = result.activeName || null;
        data.firmware = result.firmware || null;
        data.warnings = result.warnings || [];
        data.activePatch = result.patch || null;
        data.patchError = result.patch ? null : (chainWarning || 'No se pudo leer la cadena real del patch activo.');
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        data.readAt = Date.now();

        if (Number.isInteger(result.activeSlot)) {
          state.currentPreset[target.family] = result.activeSlot;
        }
      } catch (error) {
        if (token === state.read.token) {
          const data = state.deviceData[target.family];
          data.error = readErrorText(error);
          data.activePatch = null;
          data.patchError = null;
          data.previewPatch = null;
          data.previewSlot = null;
        }
      } finally {
        if (reader) {
          try { reader.close(); } catch (error) { /* noop */ }
        }
        if (token === state.read.token) state.read.reader = null;
      }
    }

    if (token === state.read.token) {
      state.read.active = false;
      state.read.currentFamily = null;
      state.read.reader = null;
      applyDisplayedPatch(state.deviceKey);
      renderAll();
      if (els.midiDialog.open) renderMidiDialog();
    }
  }

  function readDetectedDevices() {
    return enqueueIo(readDetectedDevicesNow);
  }

  function handleMidiReadButton() {
    if (state.read.active || state.preview.active) return;
    readDetectedDevices();
  }

  /* ------------------------------------------------------------
     Sincronización de cambios físicos (solo lectura)
     ------------------------------------------------------------ */

  function sameBytes(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function readGp5StateFromDevice(target) {
    return enqueueIo(async () => {
      if (!READERS || !state.midi.access || state.read.active || state.preview.active) return;
      const reader = new READERS.Gp5Reader(target.input, target.output);
      const data = state.deviceData.gp5;
      try {
        const result = await reader.readActiveState();
        if (!state.midi.access || state.read.active || state.preview.active) return;
        const slot = Number.isInteger(result.activeSlot) ? result.activeSlot : data.activeSlot;
        const changed = !data.activePatch
          || slot !== data.activeSlot
          || !sameBytes(data.activePatch.body, result.patch.body);
        if (!changed) return;

        data.activeSlot = slot;
        data.activeName = data.names && Number.isInteger(slot)
          ? data.names[slot]
          : (data.activeName || null);
        data.activePatch = result.patch;
        data.patchError = null;
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        data.readAt = Date.now();
        if (Number.isInteger(slot)) state.currentPreset.gp5 = slot;
        if (state.deviceKey === 'gp5') {
          applyDisplayedPatch('gp5', true);
          renderAll();
        }
      } catch (error) {
        /* El sondeo es silencioso; un fallo no debe sobrescribir la vista. */
      } finally {
        try { reader.close(); } catch (error) { /* noop */ }
      }
    });
  }

  function readActivePatchFromDevice(target) {
    return enqueueIo(async () => {
      if (!READERS || !state.midi.access || state.read.active || state.preview.active) return;
      const reader = new READERS.Gp180Reader(target.input, target.output);
      const data = state.deviceData.gp180;
      try {
        const patch = await reader.readActivePatch();
        if (!state.midi.access || state.read.active || state.preview.active) return;
        const changed = !data.activePatch
          || data.activeSlot !== patch.slot
          || !sameBytes(data.activePatch.raw, patch.raw);
        if (!changed) return;

        data.activeSlot = patch.slot;
        data.activeName = patch.name || null;
        data.activePatch = patch;
        data.patchError = null;
        data.previewPatch = null;
        data.previewSlot = null;
        data.error = null;
        data.readAt = Date.now();
        state.currentPreset.gp180 = patch.slot;
        if (state.deviceKey === 'gp180') {
          applyDisplayedPatch('gp180', true);
          renderAll();
        }
      } catch (error) {
        /* El sondeo es silencioso; un fallo no debe sobrescribir la vista. */
      } finally {
        try { reader.close(); } catch (error) { /* noop */ }
      }
    });
  }

  function startPhysicalSync() {
    if (state.sync.timer) return;

    const tick = () => {
      if (document.visibilityState === 'hidden') return;
      if (io.pending > 0) return;
      if (!state.midi.access || state.midi.status !== 'connected') return;
      if (state.read.active || state.preview.active) return;

      completeMidiDevices().forEach((target) => {
        if (target.family === 'gp5') readGp5StateFromDevice(target);
        else if (target.family === 'gp180') readActivePatchFromDevice(target);
      });
    };

    state.sync.timer = setInterval(tick, state.sync.intervalMs);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') tick();
    });
  }

  /* ------------------------------------------------------------
     Eventos
     ------------------------------------------------------------ */

  function bindEvents() {
    document.querySelectorAll('.device-chip').forEach((button) => {
      button.addEventListener('click', () => selectDevice(button.dataset.device));
    });

    els.prevPreset.addEventListener('click', () => loadPreset(currentPresetIndex() - 1));
    els.nextPreset.addEventListener('click', () => loadPreset(currentPresetIndex() + 1));

    document.querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.action;
        if (action === 'view-rig') closeDrawers();
        else if (action === 'open-library') openDrawer('library');
        else if (action === 'open-ideas') openDrawer('ideas');
        else if (action === 'open-settings') openDrawer('settings');
        else if (action === 'open-about') openAbout();
      });
    });

    document.querySelectorAll('[data-close-drawer]').forEach((button) => {
      button.addEventListener('click', closeDrawers);
    });
    els.backdrop.addEventListener('click', closeDrawers);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.openDrawer) closeDrawers();
    });

    els.chain.addEventListener('click', (event) => {
      const bypassButton = event.target.closest('[data-bypass]');
      if (bypassButton) {
        toggleBypass(bypassButton.dataset.bypass);
        return;
      }

      const selectButton = event.target.closest('[data-select]');
      if (selectButton) {
        selectModule(selectButton.dataset.select);
      }
    });

    els.chain.addEventListener('dblclick', (event) => {
      if (event.target.closest('.pedal-led')) return;
      const pedal = event.target.closest('.pedal');
      if (!pedal) return;
      const mod = state.modules.find((item) => item.id === pedal.dataset.moduleId);
      if (!mod || !mod.real) return;
      if (!canEditBypass()) return;
      event.preventDefault();
      openModelDialog(mod.id);
    });

    bindDragAndDrop();

    els.modelSelect.addEventListener('change', () => setModel(els.modelSelect.value));

    els.bypassToggle.addEventListener('click', () => {
      const mod = selectedModule();
      if (mod) toggleBypass(mod.id);
    });

    els.moveLeft.addEventListener('click', () => moveSelected(-1));
    els.moveRight.addEventListener('click', () => moveSelected(1));

    if (els.paramViewButtons) {
      els.paramViewButtons.forEach((button) => {
        button.addEventListener('click', () => setParamView(button.dataset.paramView));
      });
    }

    els.footswitches.addEventListener('click', (event) => {
      const remove = event.target.closest('[data-scene-delete]');
      if (remove) {
        deleteScene(Number(remove.dataset.sceneDelete));
        return;
      }
      const tile = event.target.closest('.scene-tile');
      if (tile) onSceneClick(Number(tile.dataset.scene));
    });

    els.sceneExport.addEventListener('click', exportScenes);
    els.sceneImport.addEventListener('click', () => els.sceneImportFile.click());
    els.sceneImportFile.addEventListener('change', () => {
      const file = els.sceneImportFile.files && els.sceneImportFile.files[0];
      if (!file) return;
      importSceneFile(file).finally(() => {
        els.sceneImportFile.value = '';
      });
    });

    els.modelDialogClose.addEventListener('click', closeModelDialog);
    els.modelSearch.addEventListener('input', renderModelDialogOptions);
    els.modelList.addEventListener('click', (event) => {
      const option = event.target.closest('[data-model-key]');
      if (option && !option.disabled) chooseModelFromDialog(option.dataset.modelKey);
    });
    els.modelDialog.addEventListener('click', (event) => {
      if (event.target === els.modelDialog) closeModelDialog();
    });
    els.modelDialog.addEventListener('close', () => {
      state.modelDialogModuleId = null;
    });

    els.lcd.addEventListener('dblclick', (event) => {
      event.preventDefault();
      openMonitorDialog();
    });
    els.lcd.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openMonitorDialog();
    });

    els.monitorAutoScroll.addEventListener('change', () => {
      state.monitor.autoScroll = els.monitorAutoScroll.checked;
      if (state.monitor.autoScroll && els.monitorLog) {
        els.monitorLog.scrollTop = els.monitorLog.scrollHeight;
      }
    });
    els.monitorClear.addEventListener('click', () => {
      clearMonitorEntries();
      renderMonitorLog();
    });
    els.monitorClose.addEventListener('click', closeMonitorDialog);
    els.monitorDialog.addEventListener('click', (event) => {
      if (event.target === els.monitorDialog) closeMonitorDialog();
    });

    els.presetSearch.addEventListener('input', () => {
      state.search = els.presetSearch.value;
      renderLibrary();
    });

    els.presetList.addEventListener('click', (event) => {
      const item = event.target.closest('.preset-item');
      if (!item) return;
      const index = Number(item.dataset.presetIndex);
      if (!Number.isFinite(index)) return;

      const data = state.deviceData[state.deviceKey];
      if (!data.names || !data.names.length) return;
      if (state.read.active || state.preview.active) return;

      closeDrawers();
      loadPreset(index);
    });

    els.closeAbout.addEventListener('click', () => els.aboutDialog.close());

    els.aboutDialog.addEventListener('click', (event) => {
      if (event.target === els.aboutDialog) els.aboutDialog.close();
    });

    els.settingsTabs.forEach((button) => {
      button.addEventListener('click', () => setSettingsTab(button.dataset.settingsTab));
      button.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const list = Array.from(els.settingsTabs);
        const current = list.indexOf(button);
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        const next = list[(current + delta + list.length) % list.length];
        if (next) {
          setSettingsTab(next.dataset.settingsTab);
          next.focus();
        }
      });
    });

    if (els.helpOpen) {
      els.helpOpen.addEventListener('click', openHelpDialog);
      els.helpOpen.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        openHelpDialog();
      });
    }
    if (els.helpClose) els.helpClose.addEventListener('click', closeHelpDialog);
    if (els.helpCloseX) els.helpCloseX.addEventListener('click', closeHelpDialog);
    if (els.helpDialog) {
      els.helpDialog.addEventListener('click', (event) => {
        if (event.target === els.helpDialog) closeHelpDialog();
      });
    }

    document.addEventListener('gp-studio-languagechange', () => {
      renderAll();
      if (els.midiDialog.open) renderMidiDialog();
      if (els.modelDialog && els.modelDialog.open) renderModelDialogOptions();
      if (els.monitorDialog && els.monitorDialog.open) {
        updateMonitorHeader();
        renderMonitorLog();
      }
      if (state.openDrawer === 'library') renderLibrary();
    });

    els.midiConnectBtn.addEventListener('click', handleMidiButton);

    els.closeMidi.addEventListener('click', () => els.midiDialog.close());

    els.midiRead.addEventListener('click', handleMidiReadButton);

    els.midiRescan.addEventListener('click', () => {
      if (state.midi.access) {
        scanMidiPorts();
        renderMidiDialog();
        if (!state.read.active && completeMidiDevices().some((device) => !state.deviceData[device.family].names)) {
          readDetectedDevices();
        }
      } else if (state.midi.supported) {
        connectMidi();
      } else {
        renderMidiDialog();
      }
    });

    els.midiDisconnect.addEventListener('click', disconnectMidiAccess);

    els.midiDialog.addEventListener('click', (event) => {
      if (event.target === els.midiDialog) els.midiDialog.close();
    });
  }

  function init() {
    state.midi.supported = typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
    state.midi.status = state.midi.supported ? 'idle' : 'unsupported';

    state.modules = [];
    state.selectedModuleId = null;
    state.scenes = loadSceneStore();
    augmentCatalogParamIndex();

    bindEvents();
    renderAll();
    startPhysicalSync();
  }

  init();
})();
