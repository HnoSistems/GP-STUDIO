/* GP-5 Studio V2 — laboratorio + editor con escenas y herramientas SysEx experimentales. */
(function () {
  'use strict';

  const P = window.GP5Proto;
  const S = window.GP5EditorStore;
  const I = window.GP5I18n;
  const t = I.t;
  const $ = (id) => document.getElementById(id);
  const MAX_LOG = 500;
  const FX_MAP = (() => {
    try { return JSON.parse($('fx-map').textContent || '{}'); } catch (err) { return {}; }
  })();
  const MODULES = [
    { index: 0, name: 'NR', desc: 'Noise Reduction' },
    { index: 1, name: 'PRE', desc: 'Pre-efectos' },
    { index: 2, name: 'DST', desc: 'Distorsión' },
    { index: 3, name: 'AMP', desc: 'Amplificador' },
    { index: 4, name: 'CAB', desc: 'Pantalla / IR' },
    { index: 5, name: 'EQ', desc: 'Ecualizador' },
    { index: 6, name: 'MOD', desc: 'Modulación' },
    { index: 7, name: 'DLY', desc: 'Delay' },
    { index: 8, name: 'RVB', desc: 'Reverb' },
    { index: 9, name: 'N→S', desc: 'NAM / SnapTone' },
  ];
  const FS_KEYS = ['A', 'B', 'C', 'D'];
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const pad2 = (n) => String(n).padStart(2, '0');

  let inPort = null;
  let outPort = null;
  let midiAccess = null;
  let busy = false;
  let collector = null;
  let toastTimer = null;

  let names = [];
  let nameBySlot = new Map();
  let currentSlot = null;
  let currentBody = null;
  let currentParsed = null;
  let activeTab = 'lab';
  let liveMode = false;
  let builtFrame = null;
  let builtFrameError = '';

  let editorData = S.load(window.localStorage);
  const logEl = $('log');
  const messageEls = new Map();
  let toastState = null;

  function isConnected() { return !!(inPort && outPort); }
  function selectedMethod() { return $('selMethod').value; }
  function riskAcknowledged() { return selectedMethod() !== 'sysex' || $('chkRisk').checked; }
  function nameForSlot(slot) { return nameBySlot.get(slot) || ''; }

  function setMsg(elOrId, source, params) {
    const el = typeof elOrId === 'string' ? $(elOrId) : elOrId;
    if (!el) return;
    messageEls.set(el, { source, params });
    el.textContent = t(source, params);
  }

  function clearMsg(elOrId) {
    const el = typeof elOrId === 'string' ? $(elOrId) : elOrId;
    if (!el) return;
    messageEls.delete(el);
    el.textContent = '';
  }

  function setConnInfoIdle() {
    setMsg('connInfo', 'Chrome/Edge de escritorio · Web MIDI con SysEx');
  }

  function setConnInfoConnected() {
    if (!inPort || !outPort) { setConnInfoIdle(); return; }
    setMsg('connInfo', 'Entrada: {input} · Salida: {output}', { input: inPort.name, output: outPort.name });
  }

  function refreshRegisteredMessages() {
    for (const [el, msg] of Array.from(messageEls.entries())) {
      if (!el.isConnected) { messageEls.delete(el); continue; }
      el.textContent = t(msg.source, msg.params);
    }
  }

  function showToastText(message, type) {
    const el = $('toast');
    el.textContent = message;
    el.className = 'toast ' + (type || 'ok');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 4800);
  }

  function toast(message, type) {
    toastState = null;
    showToastText(message, type);
  }

  function toastT(source, params, type) {
    toastState = { source, params };
    showToastText(t(source, params), type);
  }

  function refreshToastLanguage() {
    if (toastState && !$('toast').hidden) {
      $('toast').textContent = t(toastState.source, toastState.params);
    }
  }

  function refreshAfterLanguageChange() {
    refreshRegisteredMessages();
    refreshToastLanguage();
    buildModules();
    populateChannelSelect(true);
    populatePatchSelect();
    renderPresetList();
    renderFootswitches();
    renderScenes();
    renderEditorHeader();
    if (currentParsed) renderLabPatch(currentParsed, currentBody);
    else resetActivePatchDisplay();
    renderEditorChain();
    renderEditorStats();
    updateBuildPreview();
    if (logEl.children.length === 1 && logEl.firstElementChild.classList.contains('empty')) emptyLog();
    updateControls();
  }

  function emptyLog() {
    logEl.textContent = '';
    const d = document.createElement('div');
    d.className = 'empty';
    d.textContent = t('Sin tráfico.');
    logEl.appendChild(d);
  }

  function addLog(direction, bytes, note) {
    const data = Array.from(bytes, (b) => b & 0xFF);
    if (logEl.firstElementChild && logEl.firstElementChild.classList.contains('empty')) logEl.textContent = '';
    const line = document.createElement('div');
    line.className = 'log-line ' + direction;

    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = new Date().toLocaleTimeString(I.getLocale(), { hour12: false });
    const dir = document.createElement('span');
    dir.className = 'dir';
    dir.textContent = direction.toUpperCase();
    const hex = document.createElement('span');
    hex.className = 'hex';
    hex.textContent = P.toHex(data);

    const dec = document.createElement('span');
    dec.className = 'dec';
    if (direction === 'rx' || direction === 'tx') {
      const d = P.decodeFrame(data);
      if (d) {
        dec.textContent = `${t('clase')}=0x${d.cls.toString(16).padStart(2, '0')} · ${t('idx')}=${d.index} · ${t('len')}=${d.length}` +
          `${d.payloadHex ? ' · ' + t('payload') + '=' + d.payloadHex : ''} · ${t('CRC')} ${d.crcOk ? t('OK') : t('ERROR')}`;
        dec.classList.add(d.crcOk ? 'ok' : 'bad');
      } else if (note) {
        dec.textContent = note;
      } else if (data.length) {
        dec.textContent = t('Mensaje no SysEx o SysEx mal formado');
      }
    } else if (note) {
      dec.textContent = note;
    }

    line.append(time, dir, hex, dec);
    logEl.appendChild(line);
    while (logEl.children.length > MAX_LOG) logEl.removeChild(logEl.firstElementChild);
    if ($('chkAutoscroll').checked) logEl.scrollTop = logEl.scrollHeight;
  }

  function parseByteField(value, labelKey) {
    const s = String(value).trim();
    if (!/^(0x)?[0-9a-f]{1,2}$/i.test(s)) {
      throw new Error(t('{label}: usa uno o dos dígitos hexadecimales (00–FF).', { label: t(labelKey) }));
    }
    return parseInt(s.replace(/^0x/i, ''), 16) & 0xFF;
  }

  function updateControls() {
    const conn = isConnected();
    const method = selectedMethod();
    const riskOk = riskAcknowledged();

    $('connBadge').className = 'badge ' + (conn ? 'on' : 'off');
    $('connBadge').textContent = conn ? t('Conectado') : t('Sin conexión');

    $('btnConnect').disabled = conn || busy;
    $('btnDisconnect').disabled = !conn || busy;
    $('selMethod').disabled = !conn || busy;
    $('selChannel').disabled = !conn || busy || method === 'sysex';
    $('chkRisk').disabled = !conn || busy || method !== 'sysex';
    $('sysexRisk').hidden = method !== 'sysex';

    for (const id of ['btnReadNames', 'edReadNames', 'btnReadPatch', 'edSync']) {
      $(id).disabled = !conn || busy;
    }
    $('btnSendBuilt').disabled = !conn || busy || !builtFrame;
    $('btnSendRaw').disabled = !conn || busy;
    $('rawFrame').disabled = busy;
    $('presetSearch').disabled = names.length === 0 || busy;

    $('edPatchSelect').disabled = !conn || busy || !riskOk;
    $('edPrev').disabled = !conn || busy || !riskOk || currentSlot === null;
    $('edNext').disabled = !conn || busy || !riskOk || currentSlot === null;
    $('edAuto').disabled = busy;
    $('edLive').disabled = !conn || busy;
    $('edGap').disabled = busy;
    $('edExport').disabled = busy;
    $('edImport').disabled = busy;

    document.querySelectorAll('.preset-select').forEach((b) => {
      b.disabled = !conn || busy || !riskOk;
    });
    document.querySelectorAll('.module-btn').forEach((b) => {
      b.disabled = !conn || busy;
    });
    document.querySelectorAll('.chain-block').forEach((b) => {
      b.disabled = !conn || busy;
    });
    document.querySelectorAll('.fs-load').forEach((b) => {
      b.disabled = !conn || busy || !riskOk || b.dataset.assigned === '';
    });
    document.querySelectorAll('.fs-assign').forEach((b) => {
      b.disabled = busy;
    });
    document.querySelectorAll('.scene-main').forEach((b) => {
      let disabled = !conn || busy || currentSlot === null;
      if (liveMode && b.dataset.empty === '1') disabled = true;
      b.disabled = disabled;
    });
    document.querySelectorAll('.scene-del').forEach((b) => {
      b.disabled = busy || liveMode;
    });
  }

  function setBusy(value) {
    busy = value;
    document.body.classList.toggle('busy', busy);
    updateControls();
  }

  function findPort(map) {
    const ports = [...map.values()];
    return ports.find((p) => /GP-?5\b/i.test(p.name || '') && !/GP-?50\b/i.test(p.name || '')) || null;
  }

  function closePorts() {
    if (inPort) { try { inPort.onmidimessage = null; } catch (err) { /* ignore */ } }
    if (inPort) { try { inPort.close(); } catch (err) { /* ignore */ } }
    if (outPort) { try { outPort.close(); } catch (err) { /* ignore */ } }
    inPort = null;
    outPort = null;
  }

  function onMidiMessage(event) {
    const data = Array.from(event.data || []);
    addLog('rx', data);
    if (collector && data.length > 0 && data[0] === 0xF0) collector.push(data);
  }

  function collectRequest(frame, timeoutMs, idleMs) {
    return new Promise((resolve, reject) => {
      if (!outPort) { reject(new Error(t('Sin conexión con el GP-5.'))); return; }
      if (collector) { reject(new Error(t('Ya hay una lectura en curso.'))); return; }
      collector = [];
      const started = performance.now();
      let last = started;
      let seen = 0;
      let done = false;

      function finish() {
        if (done) return;
        done = true;
        clearInterval(timer);
        const frames = collector || [];
        collector = null;
        resolve(frames);
      }

      const timer = setInterval(() => {
        const now = performance.now();
        if (collector && collector.length !== seen) {
          seen = collector.length;
          last = now;
        }
        if (seen > 0 && now - last >= idleMs) finish();
        else if (now - started >= timeoutMs) finish();
      }, 40);

      try {
        outPort.send(frame);
        addLog('tx', frame);
      } catch (err) {
        clearInterval(timer);
        collector = null;
        reject(err);
      }
    });
  }

  async function connect() {
    if (busy) return;
    if (!navigator.requestMIDIAccess) {
      toastT('Web MIDI no está disponible en este navegador. Usa Chrome o Edge de escritorio.', null, 'error');
      return;
    }
    if (!window.isSecureContext) {
      toastT('Web MIDI requiere HTTPS o localhost. Abre el prototipo desde un servidor local.', null, 'error');
      return;
    }
    setBusy(true);
    try {
      midiAccess = await navigator.requestMIDIAccess({ sysex: true });
      const nextIn = findPort(midiAccess.inputs);
      const nextOut = findPort(midiAccess.outputs);
      if (!nextIn || !nextOut) {
        throw new Error(t('No se encontró el GP-5. Ciérralo en Valeton Suite/app del móvil y revisa el cable USB.'));
      }
      closePorts();
      inPort = nextIn;
      outPort = nextOut;
      inPort.onmidimessage = onMidiMessage;
      midiAccess.onstatechange = handleStateChange;
      setConnInfoConnected();
      setMsg('edStatus', 'Conectado. Pulsa «Leer estado actual» o elige un patch en el selector.');
      toastT('GP-5 conectado. Nada se envía hasta que pulses una acción.', null, 'ok');
    } catch (err) {
      closePorts();
      setConnInfoIdle();
      const message = String((err && err.message) || err || '');
      const permissionError = (err && err.name === 'NotAllowedError') || /permission|not allowed|denied/i.test(message);
      if (permissionError) {
        toastT('El navegador denegó el permiso Web MIDI/SysEx. Usa Chrome o Edge, concede el permiso MIDI/SysEx y vuelve a pulsar Conectar.', null, 'error');
      } else {
        toast(t('Error de conexión: {error}', { error: message }), 'error');
      }
      console.error(err);
    } finally {
      setBusy(false);
    }
  }

  function handleStateChange() {
    if (!inPort || !outPort) return;
    if (inPort.state !== 'connected' || outPort.state !== 'connected') {
      toastT('El GP-5 se desconectó.', null, 'error');
      closePorts();
      resetDeviceState();
      updateControls();
    }
  }

  function resetDeviceState() {
    names = [];
    nameBySlot = new Map();
    currentSlot = null;
    currentBody = null;
    currentParsed = null;
    liveMode = false;
    $('edLive').checked = false;
    $('chkRisk').checked = false;
    clearMsg('namesMeta');
    $('presetSearch').value = '';
    $('presetSearch').disabled = true;
    clearMsg('patchMeta');
    $('patchHex').textContent = '';
    clearMsg('moduleStatus');
    clearMsg('edStatus');
    setConnInfoIdle();
    resetActivePatchDisplay();
    populatePatchSelect();
    refreshEditorUI();
    updateBuildPreview();
    updateControls();
  }

  function resetActivePatchDisplay() {
    currentBody = null;
    currentParsed = null;
    $('patchSummary').textContent = '';
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = t('Pulsa «Leer estado actual».');
    $('patchSummary').appendChild(empty);
    $('patchHex').textContent = '';
    clearMsg('patchMeta');
    renderEditorChain();
    renderEditorStats();
  }

  function populatePatchSelect() {
    const sel = $('edPatchSelect');
    sel.textContent = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = t('— elegir patch —');
    sel.appendChild(placeholder);
    for (let slot = 0; slot < 100; slot++) {
      const opt = document.createElement('option');
      opt.value = String(slot);
      opt.textContent = pad2(slot) + (nameBySlot.has(slot) ? ' · ' + nameBySlot.get(slot) : '');
      sel.appendChild(opt);
    }
    sel.value = currentSlot == null ? '' : String(currentSlot);
  }

  function renderEditorHeader() {
    $('edSlot').textContent = currentSlot == null ? '--' : pad2(currentSlot);
    $('edName').textContent = currentSlot == null ? t('Sin patch') : (nameForSlot(currentSlot) || t('Patch {slot}', { slot: pad2(currentSlot) }));
    $('edPatchSelect').value = currentSlot == null ? '' : String(currentSlot);
  }

  async function readNames() {
    if (busy || !isConnected()) return;
    setBusy(true);
    const btnA = $('btnReadNames');
    const btnB = $('edReadNames');
    const labelA = btnA.getAttribute('data-i18n') || 'Leer nombres del GP-5';
    const labelB = btnB.getAttribute('data-i18n') || 'Leer nombres';
    btnA.textContent = t('Leyendo nombres…');
    btnB.textContent = t('Leyendo nombres…');
    try {
      const frames = await collectRequest(P.buildRequest(0x40), 6000, 600);
      if (!frames.length) throw new Error(t('El GP-5 no respondió a la lectura de nombres.'));
      const result = P.reassemble(frames);
      const blob = P.largestBlob(result);
      if (!blob) throw new Error(t('La respuesta no contiene datos reensamblables.'));
      const list = P.parseNamesBlob(blob).sort((a, b) => a.slot - b.slot);
      if (list.length !== 100 || list.some((p, i) => p.slot !== i)) {
        throw new Error(t('Se esperaban 100 presets (0–99); se obtuvieron {count}.', { count: list.length }));
      }
      names = list;
      nameBySlot = new Map(list.map((p) => [p.slot, p.name]));
      setMsg('namesMeta', '{frames} tramas · {names} nombres', { frames: frames.length, names: names.length });
      $('presetSearch').value = '';
      populatePatchSelect();
      refreshEditorUI();
      toastT('Nombres de presets leídos.', null, 'ok');
    } catch (err) {
      toast(t('Error leyendo nombres: {error}', { error: err.message }), 'error');
    } finally {
      btnA.textContent = t(labelA);
      btnB.textContent = t(labelB);
      setBusy(false);
    }
  }

  function renderPresetList() {
    const listEl = $('presetList');
    listEl.textContent = '';
    if (!names.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = t('Pulsa «Leer nombres del GP-5». El prototipo no escanea presets automáticamente.');
      listEl.appendChild(empty);
      return;
    }
    const q = $('presetSearch').value.trim().toLowerCase();
    const filtered = names.filter((p) => !q || String(p.slot).includes(q) || p.name.toLowerCase().includes(q));
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = t('Ningún preset coincide con el filtro.');
      listEl.appendChild(empty);
      return;
    }
    const riskOk = riskAcknowledged();
    const frag = document.createDocumentFragment();
    for (const preset of filtered) {
      const row = document.createElement('div');
      row.className = 'preset-row' + (currentSlot === preset.slot ? ' selected' : '');

      const slot = document.createElement('span');
      slot.className = 'preset-slot';
      slot.textContent = pad2(preset.slot);

      const name = document.createElement('span');
      name.className = 'preset-name';
      name.textContent = preset.name || t('(sin nombre)');
      name.title = preset.name || '';

      const btn = document.createElement('button');
      btn.className = 'btn tiny preset-select';
      btn.type = 'button';
      btn.textContent = t('Ir');
      btn.disabled = !isConnected() || busy || !riskOk;
      btn.addEventListener('click', () => selectPatch(preset.slot));

      row.append(slot, name, btn);
      frag.appendChild(row);
    }
    listEl.appendChild(frag);
  }

  function renderFootswitches() {
    const box = $('edFootswitches');
    box.textContent = '';
    for (const key of FS_KEYS) {
      const assigned = editorData.footswitches[key];
      const tile = document.createElement('div');
      tile.className = 'fs-tile' + (assigned != null && assigned === currentSlot ? ' active' : '');

      const head = document.createElement('div');
      head.className = 'fs-head';
      const letter = document.createElement('span');
      letter.className = 'fs-letter';
      letter.textContent = key;
      const led = document.createElement('span');
      led.className = 'fs-led';
      led.title = t('LED del footswitch');
      head.append(letter, led);

      const load = document.createElement('button');
      load.className = 'fs-load';
      load.type = 'button';
      load.dataset.assigned = assigned == null ? '' : String(assigned);
      load.disabled = !isConnected() || busy || !riskAcknowledged() || assigned == null;
      const slotEl = document.createElement('span');
      slotEl.className = 'fs-slot';
      slotEl.textContent = assigned == null ? '—' : pad2(assigned);
      const nameEl = document.createElement('span');
      nameEl.className = 'fs-name';
      nameEl.textContent = assigned == null ? t('Sin asignar') : (nameForSlot(assigned) || t('Sin nombre'));
      nameEl.title = nameEl.textContent;
      load.append(slotEl, nameEl);
      load.title = assigned == null ? t('Asigna un patch desde el botón Asignar') : t('Cargar el patch asignado en el pedal');
      load.addEventListener('click', () => loadFootswitch(key));

      const actions = document.createElement('div');
      actions.className = 'fs-actions';
      const assign = document.createElement('button');
      assign.className = 'btn tiny fs-assign';
      assign.type = 'button';
      assign.textContent = t('Asignar');
      assign.title = t('Asignar un slot de patch a este footswitch');
      assign.addEventListener('click', (ev) => {
        ev.stopPropagation();
        assignFootswitchPrompt(key);
      });
      actions.appendChild(assign);

      tile.append(head, load, actions);
      box.appendChild(tile);
    }
  }

  function renderScenes() {
    const grid = $('edScenes');
    grid.textContent = '';
    if (currentSlot === null) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = t('Lee el estado actual o selecciona un patch para ver sus escenas.');
      grid.appendChild(empty);
      clearMsg('edScenesMeta');
      return;
    }
    let storedCount = 0;
    for (let i = 1; i <= S.SCENE_COUNT; i++) {
      const scene = S.getScene(editorData, currentSlot, i);
      if (scene) storedCount++;
      const tile = document.createElement('div');
      tile.className = 'scene-tile' + (scene ? '' : ' empty') + (liveMode ? ' live' : '');

      const main = document.createElement('button');
      main.className = 'scene-main';
      main.type = 'button';
      main.dataset.scene = String(i);
      main.dataset.empty = scene ? '0' : '1';
      main.disabled = !isConnected() || busy || (liveMode && !scene);
      const idx = document.createElement('span');
      idx.className = 'scene-index';
      idx.textContent = t('Escena {n}', { n: i });
      const name = document.createElement('span');
      name.className = 'scene-name';
      name.textContent = scene ? scene.name : t('Vacía');
      name.title = scene ? t('Recordar «{name}»', { name: scene.name }) : t('Capturar la escena con el estado actual');
      main.append(idx, name);
      main.title = scene
        ? t('Recordar «{name}»', { name: scene.name })
        : (liveMode ? t('Las escenas vacías no se pueden capturar en Live') : t('Capturar escena desde el estado actual'));
      main.addEventListener('click', () => onSceneClick(i));

      tile.appendChild(main);
      if (scene && !liveMode) {
        const del = document.createElement('button');
        del.className = 'scene-del';
        del.type = 'button';
        del.textContent = '×';
        del.title = t('Borrar escena {n}', { n: i });
        del.addEventListener('click', (ev) => {
          ev.stopPropagation();
          deleteScene(i);
        });
        tile.appendChild(del);
      }
      grid.appendChild(tile);
    }
    setMsg('edScenesMeta', 'Patch {slot} · {count}/8 escenas', { slot: pad2(currentSlot), count: storedCount });
    updateControls();
  }

  function renderEditorChain() {
    const chainEl = $('edChain');
    chainEl.textContent = '';
    if (!currentParsed) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = t('Lee el estado actual para ver la cadena.');
      chainEl.appendChild(empty);
      clearMsg('edChainNote');
      return;
    }
    const mask = currentParsed.bypassMask == null ? 0 : currentParsed.bypassMask;
    let snapOn = false;
    currentParsed.chain.forEach((model, position) => {
      if (position > 0) {
        const arrow = document.createElement('span');
        arrow.className = 'arrow';
        arrow.textContent = '→';
        chainEl.appendChild(arrow);
      }
      if (!model) {
        const missing = document.createElement('span');
        missing.className = 'meta';
        missing.textContent = t('vacío');
        chainEl.appendChild(missing);
        return;
      }
      const active = Boolean((mask >>> (model.index & 31)) & 1);
      if (active && (model.module === 'N→S' || /^Tone Catch/i.test(model.title || ''))) snapOn = true;
      const btn = document.createElement('button');
      btn.className = 'chain-block ' + (active ? 'on' : 'off');
      btn.type = 'button';
      btn.dataset.index = String(model.index);
      btn.disabled = !isConnected() || busy;
      btn.title = t('{module} · {title} · fxid {fxid} · clic para {action}', {
        module: model.module || t('bloque'),
        title: model.title || model.key,
        fxid: model.key,
        action: active ? t('apagar') : t('encender'),
      });
      const small = document.createElement('small');
      small.textContent = model.module || '?';
      const title = document.createElement('span');
      title.textContent = model.title || model.key;
      const state = document.createElement('em');
      state.textContent = active ? 'ON' : 'OFF';
      btn.append(small, title, state);
      btn.addEventListener('click', () => sendModule(model.index, !active));
      chainEl.appendChild(btn);
    });
    if (snapOn) {
      setMsg('edChainNote', 'N→S está ON: el pedal trata AMP y CAB como bypass efectivo; aquí se muestra el bit guardado de cada bloque.');
    } else {
      clearMsg('edChainNote');
    }
  }

  function renderEditorStats() {
    const box = $('edStats');
    box.textContent = '';
    if (!currentParsed) return;
    const mask = currentParsed.bypassMask == null ? 0 : currentParsed.bypassMask;
    const activeCount = S.maskBits(mask).filter(Boolean).length;
    const values = [
      [t('Volumen'), currentParsed.settings.volume != null ? String(currentParsed.settings.volume) : '—'],
      [t('BPM'), currentParsed.settings.bpm != null ? String(currentParsed.settings.bpm) : '—'],
      [t('Bloques ON'), String(activeCount)],
      [t('Máscara'), '0x' + mask.toString(16).toUpperCase().padStart(8, '0')],
    ];
    for (const [label, value] of values) {
      const stat = document.createElement('div');
      stat.className = 'stat';
      const s = document.createElement('span');
      s.textContent = label;
      const strong = document.createElement('strong');
      strong.textContent = value;
      strong.title = value;
      stat.append(s, strong);
      box.appendChild(stat);
    }
  }

  function renderLabPatch(parsed, body) {
    const summary = $('patchSummary');
    summary.textContent = '';

    const stats = document.createElement('div');
    stats.className = 'stat-grid';
    const values = [
      [t('Volumen'), parsed.settings.volume != null ? String(parsed.settings.volume) : '—'],
      [t('BPM'), parsed.settings.bpm != null ? String(parsed.settings.bpm) : '—'],
      [t('Bloques'), String(parsed.models.length)],
      [t('Máscara'), parsed.bypassMask != null ? '0x' + parsed.bypassMask.toString(16).toUpperCase().padStart(8, '0') : '—'],
    ];
    for (const [label, value] of values) {
      const stat = document.createElement('div');
      stat.className = 'stat';
      const s = document.createElement('span');
      s.textContent = label;
      const strong = document.createElement('strong');
      strong.textContent = value;
      strong.title = value;
      stat.append(s, strong);
      stats.appendChild(stat);
    }
    summary.appendChild(stats);

    const chain = document.createElement('div');
    chain.className = 'chain';
    parsed.chain.forEach((model, position) => {
      if (position > 0) {
        const arrow = document.createElement('span');
        arrow.className = 'arrow';
        arrow.textContent = '→';
        chain.appendChild(arrow);
      }
      const chip = document.createElement('div');
      chip.className = 'chip-model';
      const mod = document.createElement('small');
      mod.textContent = model ? (model.module || t('desconocido')) : '—';
      const title = document.createElement('span');
      title.textContent = model ? (model.title || model.key) : t('bloque vacío');
      if (model) chip.title = t('fxid {fxid} · registro {index}', { fxid: model.key, index: model.index });
      chip.append(mod, title);
      chain.appendChild(chip);
    });
    summary.appendChild(chain);

    if (parsed.footswitches) {
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = t('Footswitches del pedal: fs1={fs1} · fs2={fs2}', {
        fs1: parsed.footswitches.fs1,
        fs2: parsed.footswitches.fs2,
      }) + (parsed.params ? ' · ' + t('80 parámetros float leídos') : '');
      summary.appendChild(meta);
    }
    $('patchHex').textContent = P.toHex(body);
  }

  function applyActivePatch(body, parsed, frameCount) {
    currentBody = body;
    currentParsed = parsed;
    setMsg('patchMeta', '{bytes} bytes · {frames} tramas', { bytes: body.length, frames: frameCount });
    renderLabPatch(parsed, body);
    renderEditorChain();
    renderEditorStats();
  }

  async function readCurrentPatchNumberInternal() {
    const frames = await collectRequest(P.buildRequest(0x43), 2500, 350);
    return P.parseCurrentPatchNumber(frames);
  }

  async function readPatchBodyInternal() {
    const frames = await collectRequest(P.buildRequest(0x41), 5000, 500);
    if (!frames.length) throw new Error(t('El GP-5 no respondió a la lectura del patch activo.'));
    const result = P.reassemble(frames);
    const blob = P.largestBlob(result);
    if (!blob) throw new Error(t('La respuesta no contiene datos reensamblables.'));
    const body = P.patchBodyFromBlob(blob);
    const parsed = P.parsePatchBody(body, FX_MAP);
    return { body, parsed, frames: frames.length };
  }

  function refreshEditorUI() {
    renderEditorHeader();
    renderFootswitches();
    renderScenes();
    renderPresetList();
    updateControls();
  }

  async function syncCurrentPatch() {
    if (busy || !isConnected()) return;
    setBusy(true);
    try {
      let slot = null;
      try {
        slot = await readCurrentPatchNumberInternal();
      } catch (err) {
        console.error(err);
      }
      if (slot !== null) {
        if (currentSlot !== slot) resetActivePatchDisplay();
        currentSlot = slot;
        refreshEditorUI();
      }
      await sleep(220);
      const result = await readPatchBodyInternal();
      applyActivePatch(result.body, result.parsed, result.frames);
      if (currentSlot !== null) {
        setMsg('edStatus', 'Patch {slot} leído.', { slot: pad2(currentSlot) });
        toastT('Preset {slot} leído.', { slot: pad2(currentSlot) }, 'ok');
      } else {
        setMsg('edStatus', 'Cuerpo leído, pero no se pudo detectar el número de patch.');
        toastT('Cuerpo leído; no se pudo detectar el número de patch.', null, 'error');
      }
    } catch (err) {
      toast(t('Error leyendo estado actual: {error}', { error: err.message }), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function selectPatch(slot) {
    if (busy || !isConnected()) return;
    const method = selectedMethod();
    if (method === 'sysex' && !$('chkRisk').checked) {
      toastT('Marca la casilla de advertencia para usar la selección SysEx.', null, 'error');
      return;
    }
    const channel = Number($('selChannel').value || 1);
    let frame;
    let label;
    if (method === 'cc') {
      frame = P.selectPresetCCFrame(slot, channel);
      label = t('Control Change CC#0 · canal {channel}', { channel });
    } else if (method === 'pc') {
      frame = [0xC0 | ((channel - 1) & 0x0F), slot & 0x7F];
      label = t('Program Change · canal {channel}', { channel });
    } else {
      frame = P.selectPresetFrame(slot);
      label = 'SysEx 11 43';
    }
    setBusy(true);
    try {
      outPort.send(frame);
      addLog('tx', frame, label);
      await sleep(500);
      const actual = await readCurrentPatchNumberInternal();
      if (actual === null) {
        setMsg('edStatus', 'Selección enviada al slot {slot}, pero no se pudo verificar el patch actual. Pulsa «Leer estado actual».', { slot: pad2(slot) });
        toastT('Selección enviada, pero no se pudo verificar el número de patch.', null, 'error');
        refreshEditorUI();
        return;
      }
      if (actual !== currentSlot) resetActivePatchDisplay();
      currentSlot = actual;
      refreshEditorUI();
      if (actual !== slot) {
        setMsg('edStatus', 'El pedal informa patch {actual}; la selección al {slot} no se aplicó. Revisa el canal MIDI o el método.', { actual: pad2(actual), slot: pad2(slot) });
        toastT('El GP-5 no cambió al slot {slot}; está en {actual}.', { slot: pad2(slot), actual: pad2(actual) }, 'error');
        return;
      }
      setMsg('edStatus', 'Patch {slot} seleccionado y verificado.', { slot: pad2(actual) });
      toastT('Patch {slot} seleccionado.', { slot: pad2(actual) }, 'ok');
      if ($('edAuto').checked) {
        await sleep(350);
        const result = await readPatchBodyInternal();
        applyActivePatch(result.body, result.parsed, result.frames);
        setMsg('edStatus', 'Patch {slot} seleccionado y leído.', { slot: pad2(actual) });
      }
    } catch (err) {
      refreshEditorUI();
      toast(t('No se pudo seleccionar el patch: {error}', { error: err.message }), 'error');
    } finally {
      setBusy(false);
    }
  }

  function stepPatch(delta) {
    if (currentSlot === null) {
      toastT('Primero lee el estado actual o elige un patch en el selector.', null, 'error');
      return;
    }
    const next = (currentSlot + delta + 100) % 100;
    selectPatch(next);
  }

  function sendModule(index, on) {
    if (busy || !isConnected()) return;
    const frame = P.moduleFrame(index, on);
    try {
      outPort.send(frame);
      addLog('tx', frame, `Módulo ${index} ${on ? 'ON' : 'OFF'}`);
      if (currentParsed && currentParsed.bypassMask != null) {
        if (on) currentParsed.bypassMask |= (1 << (index & 31));
        else currentParsed.bypassMask &= ~(1 << (index & 31));
        renderEditorChain();
        renderEditorStats();
      }
      setMsg('moduleStatus', 'Módulo {index} → {state} enviado.', { index, state: on ? 'ON' : 'OFF' });
    } catch (err) {
      toast(t('No se pudo enviar el módulo: {error}', { error: err.message }), 'error');
    }
  }

  function buildModules() {
    const container = $('modules');
    container.textContent = '';
    for (const mod of MODULES) {
      const row = document.createElement('div');
      row.className = 'module-row';

      const index = document.createElement('span');
      index.className = 'module-index';
      index.textContent = pad2(mod.index);

      const name = document.createElement('div');
      name.className = 'module-name';
      const strong = document.createElement('strong');
      strong.textContent = mod.name;
      const small = document.createElement('small');
      small.textContent = t(mod.desc);
      name.append(strong, small);

      const actions = document.createElement('div');
      actions.className = 'module-actions';
      for (const on of [true, false]) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn tiny module-btn ' + (on ? 'on' : 'off');
        btn.textContent = on ? 'ON' : 'OFF';
        btn.title = `${mod.name} ${on ? 'ON' : 'OFF'}`;
        btn.addEventListener('click', () => {
          if (busy || !isConnected()) return;
          sendModule(mod.index, on);
        });
        actions.appendChild(btn);
      }

      row.append(index, name, actions);
      container.appendChild(row);
    }
  }

  function updateBuildPreview() {
    const wrap = $('buildPreviewWrap');
    try {
      const cls = parseByteField($('buildClass').value, 'Clase');
      const idx = parseByteField($('buildIndex').value, 'Index');
      const payload = P.parseHex($('buildPayload').value);
      builtFrame = P.buildFrame(cls, idx, payload);
      builtFrameError = '';
      $('buildPreview').textContent = P.toHex(builtFrame);
      wrap.classList.remove('bad');
    } catch (err) {
      builtFrame = null;
      builtFrameError = t(err.message);
      $('buildPreview').textContent = builtFrameError;
      wrap.classList.add('bad');
    }
    updateControls();
  }

  function sendBuiltFrame() {
    if (busy || !isConnected() || !builtFrame) return;
    try {
      outPort.send(builtFrame);
      addLog('tx', builtFrame);
      toastT('Trama enviada.', null, 'ok');
    } catch (err) {
      toast(t('No se pudo enviar la trama: {error}', { error: err.message }), 'error');
    }
  }

  function sendRawFrame() {
    if (busy || !isConnected()) return;
    try {
      const frame = P.parseHex($('rawFrame').value);
      if (!P.isSysEx(frame)) throw new Error(t('La trama debe comenzar con F0 y terminar con F7.'));
      outPort.send(frame);
      addLog('tx', frame);
      toastT('Trama SysEx cruda enviada.', null, 'ok');
    } catch (err) {
      toast(t('Trama inválida: {error}', { error: t(err.message) }), 'error');
    }
  }

  function switchTab(name) {
    activeTab = name;
    document.querySelectorAll('.tab').forEach((btn) => {
      const on = btn.dataset.tab === name;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    $('tab-lab').hidden = name !== 'lab';
    $('tab-editor').hidden = name !== 'editor';
  }

  function populateChannelSelect(preserveValue) {
    const channel = $('selChannel');
    const previous = channel.value;
    channel.textContent = '';
    for (let i = 1; i <= 16; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = String(i);
      channel.appendChild(opt);
    }
    channel.value = preserveValue && previous ? previous : '1';
  }

  function saveEditorData() {
    const ok = S.save(window.localStorage, editorData);
    if (!ok) toastT('No se pudo guardar en el almacenamiento del navegador.', null, 'error');
    return ok;
  }

  function assignFootswitchPrompt(key) {
    if (busy) return;
    const current = editorData.footswitches[key];
    const raw = window.prompt(t('Slot de patch (0–99) para el footswitch {key}. Déjalo vacío para desasignar:', { key }), current == null ? '' : String(current));
    if (raw === null) return;
    const text = raw.trim();
    if (text === '') {
      S.assignFootswitch(editorData, key, null);
      saveEditorData();
      renderFootswitches();
      updateControls();
      return;
    }
    const n = Number(text);
    if (!Number.isInteger(n) || n < 0 || n > 99) {
      toastT('Slot inválido: usa un número entero entre 0 y 99.', null, 'error');
      return;
    }
    S.assignFootswitch(editorData, key, n);
    saveEditorData();
    renderFootswitches();
    updateControls();
    toastT('Footswitch {key} asignado al slot {slot}.', { key, slot: pad2(n) }, 'ok');
  }

  function loadFootswitch(key) {
    const slot = editorData.footswitches[key];
    if (slot == null) {
      toastT('El footswitch {key} no tiene un patch asignado.', { key }, 'error');
      return;
    }
    selectPatch(slot);
  }

  function onSceneClick(index) {
    if (busy || !isConnected() || currentSlot === null) return;
    const scene = S.getScene(editorData, currentSlot, index);
    if (!scene) {
      if (liveMode) {
        toastT('En Live mode una escena vacía no se puede capturar.', null, 'error');
        return;
      }
      captureScene(index);
      return;
    }
    recallScene(index, scene);
  }

  async function captureScene(index) {
    if (busy || !isConnected()) return;
    const promptText = window.prompt(
      t('Nombre de la escena {index} (máximo 10 caracteres):', { index }),
      t('Escena {n}', { n: index }),
    );
    if (promptText === null) return;
    const sceneName = S.sanitizeName(promptText) || t('Escena {n}', { n: index });
    setBusy(true);
    try {
      const slot = await readCurrentPatchNumberInternal();
      if (slot === null) throw new Error(t('No se pudo detectar el número de patch actual.'));
      if (currentSlot !== slot) resetActivePatchDisplay();
      currentSlot = slot;
      refreshEditorUI();
      await sleep(220);
      const result = await readPatchBodyInternal();
      applyActivePatch(result.body, result.parsed, result.frames);
      const mask = (result.parsed.bypassMask == null ? 0 : result.parsed.bypassMask) & 0x3FF;
      const ok = S.setScene(editorData, slot, index, { name: sceneName, mask, capturedAt: new Date().toISOString() });
      if (!ok) throw new Error(t('No se pudo crear la escena.'));
      saveEditorData();
      renderScenes();
      renderFootswitches();
      setMsg('edStatus', 'Escena {index} «{name}» capturada para el patch {slot} (solo bloques ON/OFF).', {
        index, name: sceneName, slot: pad2(slot),
      });
      toastT('Escena guardada en este navegador.', null, 'ok');
    } catch (err) {
      toast(t('No se pudo capturar la escena: {error}', { error: err.message }), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function recallScene(index, scene) {
    if (busy || !isConnected()) return;
    setBusy(true);
    try {
      const gap = Math.min(500, Math.max(0, Number($('edGap').value || 0)));
      for (let i = 0; i < 10; i++) {
        const on = Boolean(scene.mask & (1 << i));
        const frame = P.moduleFrame(i, on);
        outPort.send(frame);
        addLog('tx', frame, `Escena ${index}: módulo ${i} ${on ? 'ON' : 'OFF'}`);
        await sleep(gap);
      }
      if (currentParsed && currentParsed.bypassMask != null) {
        currentParsed.bypassMask = scene.mask;
        renderEditorChain();
        renderEditorStats();
      }
      setMsg('edStatus', 'Escena {index} «{name}» recordada (bloques ON/OFF).', { index, name: scene.name });
      toastT('Escena {index} recordada.', { index }, 'ok');
    } catch (err) {
      toast(t('No se pudo recordar la escena: {error}', { error: err.message }), 'error');
    } finally {
      setBusy(false);
    }
  }

  function deleteScene(index) {
    if (busy || liveMode || currentSlot === null) return;
    const scene = S.getScene(editorData, currentSlot, index);
    if (!scene) return;
    if (!window.confirm(t('¿Borrar la escena {index} «{name}» del patch {slot}?', {
      index, name: scene.name, slot: pad2(currentSlot),
    }))) return;
    S.clearScene(editorData, currentSlot, index);
    saveEditorData();
    renderScenes();
    renderFootswitches();
    updateControls();
    toastT('Escena {index} borrada.', { index }, 'ok');
  }

  function exportEditorData() {
    const text = S.exportState(editorData);
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    a.href = url;
    a.download = `gp5_studio_v2_escenas_${stamp}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toastT('Datos de escenas y A–D exportados.', null, 'ok');
  }

  async function importEditorData(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = S.importState(text);
      if (!window.confirm(t('La importación reemplazará las escenas y las asignaciones A–D actuales. ¿Continuar?'))) return;
      editorData = imported;
      saveEditorData();
      $('edGap').value = editorData.settings.gapMs;
      renderFootswitches();
      renderScenes();
      updateControls();
      toastT('Escenas y asignaciones importadas.', null, 'ok');
    } catch (err) {
      toast(t('No se pudo importar: {error}', { error: err.message }), 'error');
    }
  }

  function init() {
    buildModules();
    populateChannelSelect();
    editorData = S.load(window.localStorage);
    $('edGap').value = String(editorData.settings.gapMs);
    emptyLog();
    currentSlot = null;
    currentBody = null;
    currentParsed = null;
    populatePatchSelect();
    resetActivePatchDisplay();
    renderFootswitches();
    renderScenes();
    renderEditorHeader();
    setConnInfoIdle();
    updateBuildPreview();
    updateControls();

    $('btnConnect').addEventListener('click', connect);
    $('btnDisconnect').addEventListener('click', () => {
      if (busy) return;
      closePorts();
      resetDeviceState();
      updateControls();
    });
    $('btnReadNames').addEventListener('click', readNames);
    $('edReadNames').addEventListener('click', readNames);
    $('btnReadPatch').addEventListener('click', syncCurrentPatch);
    $('edSync').addEventListener('click', syncCurrentPatch);
    $('selMethod').addEventListener('change', () => {
      if ($('selMethod').value !== 'sysex') $('chkRisk').checked = false;
      updateControls();
      renderPresetList();
    });
    $('chkRisk').addEventListener('change', () => {
      updateControls();
      renderPresetList();
    });
    $('btnBuild').addEventListener('click', () => {
      updateBuildPreview();
      if (builtFrameError) toast(t('Error: {error}', { error: builtFrameError }), 'error');
      else toastT('Trama construida.', null, 'ok');
    });
    $('btnSendBuilt').addEventListener('click', sendBuiltFrame);
    $('btnSendRaw').addEventListener('click', sendRawFrame);
    for (const id of ['buildClass', 'buildIndex', 'buildPayload']) {
      $(id).addEventListener('input', updateBuildPreview);
    }
    document.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        $('buildPayload').value = chip.dataset.example || '';
        updateBuildPreview();
      });
    });
    $('presetSearch').addEventListener('input', renderPresetList);
    $('btnClearLog').addEventListener('click', emptyLog);

    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $('edPrev').addEventListener('click', () => stepPatch(-1));
    $('edNext').addEventListener('click', () => stepPatch(1));
    $('edPatchSelect').addEventListener('change', () => {
      const value = $('edPatchSelect').value;
      if (value === '' || busy) return;
      selectPatch(Number(value));
    });
    $('edLive').addEventListener('change', () => {
      liveMode = $('edLive').checked;
      renderScenes();
      renderFootswitches();
      updateControls();
      if (liveMode) toastT('Live mode activado: 1–8 recuerdan escenas; A–D cargan footswitches.', null, 'ok');
    });
    $('edGap').addEventListener('change', () => {
      const gap = Math.min(500, Math.max(0, Math.round(Number($('edGap').value || 0))));
      $('edGap').value = String(gap);
      editorData.settings.gapMs = gap;
      saveEditorData();
    });
    $('edExport').addEventListener('click', exportEditorData);
    $('edImport').addEventListener('change', () => {
      const file = $('edImport').files && $('edImport').files[0];
      if (file) importEditorData(file).finally(() => { $('edImport').value = ''; });
    });

    document.addEventListener('gp5-languagechange', refreshAfterLanguageChange);

    document.addEventListener('keydown', (ev) => {
      if (busy || activeTab !== 'editor' || !isConnected() || !liveMode) return;
      if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
      if (document.querySelector('.color-modal:not([hidden]), #helpModal:not([hidden])')) return;
      const target = ev.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      const key = String(ev.key || '').toLowerCase();
      if (key >= '1' && key <= '8') {
        ev.preventDefault();
        onSceneClick(Number(key));
      } else if (FS_KEYS.some((k) => k.toLowerCase() === key)) {
        ev.preventDefault();
        loadFootswitch(key.toUpperCase());
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
