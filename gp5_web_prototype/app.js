/* GP-5 Web Prototype — interfaz Web MIDI. No oficial. */
(function () {
  'use strict';

  const P = window.GP5Proto;
  const $ = (id) => document.getElementById(id);
  const MAX_LOG = 500;
  const FX_MAP = (() => {
    try { return JSON.parse($('fx-map').textContent || '{}'); } catch (err) { return {}; }
  })();

  const MODULES = [
    { index: 0, name: 'NR', desc: 'Noise Reduction' },
    { index: 1, name: 'PRE', desc: 'Pre-Efectos' },
    { index: 2, name: 'DST', desc: 'Distorsión' },
    { index: 3, name: 'AMP', desc: 'Amplificador' },
    { index: 4, name: 'CAB', desc: 'Pantalla / IR' },
    { index: 5, name: 'EQ', desc: 'Ecualizador' },
    { index: 6, name: 'MOD', desc: 'Modulación' },
    { index: 7, name: 'DLY', desc: 'Delay' },
    { index: 8, name: 'RVB', desc: 'Reverb' },
    { index: 9, name: 'N→S', desc: 'NAM / SnapTone' },
  ];

  let inPort = null;
  let outPort = null;
  let midiAccess = null;
  let busy = false;
  let collector = null;
  let names = [];
  let selectedSlot = null;
  let builtFrame = null;
  let builtFrameError = '';
  let toastTimer = null;
  const logEl = $('log');

  function isConnected() { return !!(inPort && outPort); }

  function toast(message, type) {
    const el = $('toast');
    el.textContent = message;
    el.className = 'toast ' + (type || 'ok');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 4800);
  }

  function emptyLog() {
    logEl.textContent = '';
    const d = document.createElement('div');
    d.className = 'empty';
    d.textContent = 'Sin tráfico.';
    logEl.appendChild(d);
  }

  function addLog(direction, bytes, note) {
    const data = Array.from(bytes, (b) => b & 0xFF);
    if (logEl.firstElementChild && logEl.firstElementChild.classList.contains('empty')) logEl.textContent = '';
    const line = document.createElement('div');
    line.className = 'log-line ' + direction;

    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = new Date().toLocaleTimeString('es-VE', { hour12: false });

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
        dec.textContent = `clase=0x${d.cls.toString(16).padStart(2, '0')} · idx=${d.index} · len=${d.length}` +
          `${d.payloadHex ? ' · payload=' + d.payloadHex : ''} · CRC ${d.crcOk ? 'OK' : 'ERROR'}`;
        dec.classList.add(d.crcOk ? 'ok' : 'bad');
      } else if (note) {
        dec.textContent = note;
      } else if (data.length) {
        dec.textContent = 'Mensaje no SysEx o SysEx mal formado';
      }
    } else if (note) {
      dec.textContent = note;
    }

    line.append(time, dir, hex, dec);
    logEl.appendChild(line);
    while (logEl.children.length > MAX_LOG) logEl.removeChild(logEl.firstElementChild);
    if ($('chkAutoscroll').checked) logEl.scrollTop = logEl.scrollHeight;
  }

  function parseByteField(value, label) {
    const s = String(value).trim();
    if (!/^(0x)?[0-9a-f]{1,2}$/i.test(s)) throw new Error(`${label}: usa uno o dos dígitos hexadecimales (00–FF).`);
    return parseInt(s.replace(/^0x/i, ''), 16) & 0xFF;
  }

  function updateControls() {
    const conn = isConnected();
    const method = $('selMethod').value;
    const riskOk = method !== 'sysex' || $('chkRisk').checked;

    $('connBadge').className = 'badge ' + (conn ? 'on' : 'off');
    $('connBadge').textContent = conn ? 'Conectado' : 'Sin conexión';

    $('btnConnect').disabled = conn || busy;
    $('btnDisconnect').disabled = !conn || busy;
    $('btnReadNames').disabled = !conn || busy;
    $('btnReadPatch').disabled = !conn || busy;
    $('btnSendBuilt').disabled = !conn || busy || !builtFrame;
    $('btnSendRaw').disabled = !conn || busy;
    $('selMethod').disabled = !conn || busy;
    $('selChannel').disabled = !conn || busy || method !== 'pc';
    $('chkRisk').disabled = !conn || busy || method !== 'sysex';
    $('sysexRisk').hidden = method !== 'sysex';
    $('presetSearch').disabled = names.length === 0 || busy;
    $('rawFrame').disabled = busy;

    document.querySelectorAll('.preset-select').forEach((b) => {
      b.disabled = !conn || busy || !riskOk;
    });
    document.querySelectorAll('.module-btn').forEach((b) => {
      b.disabled = !conn || busy;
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

  function clearDeviceData() {
    names = [];
    selectedSlot = null;
    $('namesMeta').textContent = '';
    $('presetSearch').value = '';
    $('patchMeta').textContent = '';
    $('patchSummary').textContent = '';
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'Pulsa «Leer cuerpo del preset activo».';
    $('patchSummary').appendChild(empty);
    $('patchHex').textContent = '';
    $('moduleStatus').textContent = '';
    renderPresetList();
  }

  function disconnect() {
    closePorts();
    $('connInfo').textContent = 'Chrome/Edge de escritorio · Web MIDI con SysEx';
    clearDeviceData();
    updateControls();
  }

  function handleStateChange() {
    if (!inPort || !outPort) return;
    if (inPort.state !== 'connected' || outPort.state !== 'connected') {
      toast('El GP-5 se desconectó.', 'error');
      closePorts();
      clearDeviceData();
      updateControls();
    }
  }

  async function connect() {
    if (busy) return;
    if (!navigator.requestMIDIAccess) {
      toast('Web MIDI no está disponible en este navegador. Usa Chrome o Edge de escritorio.', 'error');
      return;
    }
    if (!window.isSecureContext) {
      toast('Web MIDI requiere HTTPS o localhost. Abre el prototipo desde un servidor local.', 'error');
      return;
    }
    setBusy(true);
    try {
      midiAccess = await navigator.requestMIDIAccess({ sysex: true });
      const nextIn = findPort(midiAccess.inputs);
      const nextOut = findPort(midiAccess.outputs);
      if (!nextIn || !nextOut) {
        throw new Error('No se encontró el GP-5. Ciérralo en Valeton Suite/app del móvil y revisa el cable USB.');
      }
      closePorts();
      inPort = nextIn;
      outPort = nextOut;
      inPort.onmidimessage = onMidiMessage;
      midiAccess.onstatechange = handleStateChange;
      $('connInfo').textContent = `Entrada: ${inPort.name} · Salida: ${outPort.name}`;
      toast('GP-5 conectado. Nada se envía hasta que pulses una acción.', 'ok');
    } catch (err) {
      closePorts();
      const message = String((err && err.message) || err || '');
      const permissionError = (err && err.name === 'NotAllowedError') || /permission|not allowed|denied/i.test(message);
      if (permissionError) {
        $('connInfo').textContent = 'Permiso MIDI/SysEx denegado. En Chrome o Edge pulsa el candado de la URL → Permisos del sitio → MIDI/SysEx → Permitir, y reintenta.';
        toast('El navegador denegó el permiso Web MIDI/SysEx. Usa Chrome o Edge, concede el permiso MIDI/SysEx y vuelve a pulsar Conectar.', 'error');
      } else {
        $('connInfo').textContent = 'Sin conexión';
        toast('Error de conexión: ' + message, 'error');
      }
      console.error(err);
    } finally {
      setBusy(false);
    }
  }

  function onMidiMessage(event) {
    const data = Array.from(event.data || []);
    addLog('rx', data);
    if (collector && data.length > 0 && data[0] === 0xF0) collector.push(data);
  }

  function collectRequest(frame, timeoutMs, idleMs) {
    return new Promise((resolve, reject) => {
      if (!outPort) { reject(new Error('Sin conexión con el GP-5.')); return; }
      if (collector) { reject(new Error('Ya hay una lectura en curso.')); return; }
      collector = [];
      let started = performance.now();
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

  async function readNames() {
    if (busy || !isConnected()) return;
    setBusy(true);
    const button = $('btnReadNames');
    const original = button.textContent;
    button.textContent = 'Leyendo nombres…';
    try {
      const frames = await collectRequest(P.buildRequest(0x40), 6000, 600);
      if (!frames.length) throw new Error('El GP-5 no respondió a la lectura de nombres.');
      const result = P.reassemble(frames);
      const blob = P.largestBlob(result);
      if (!blob) throw new Error('La respuesta no contiene datos reensamblables.');
      const list = P.parseNamesBlob(blob).sort((a, b) => a.slot - b.slot);
      if (list.length !== 100 || list.some((p, i) => p.slot !== i)) {
        throw new Error(`Se esperaban 100 presets (0–99); se obtuvieron ${list.length}.`);
      }
      names = list;
      selectedSlot = null;
      $('namesMeta').textContent = `${frames.length} tramas · ${names.length} nombres`;
      $('presetSearch').value = '';
      renderPresetList();
      toast('Nombres de presets leídos.', 'ok');
    } catch (err) {
      toast('Error leyendo nombres: ' + err.message, 'error');
    } finally {
      button.textContent = original;
      setBusy(false);
    }
  }

  function renderPresetList() {
    const listEl = $('presetList');
    listEl.textContent = '';
    if (!names.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Pulsa «Leer nombres del GP-5». El prototipo no escanea presets automáticamente.';
      listEl.appendChild(empty);
      return;
    }
    const q = $('presetSearch').value.trim().toLowerCase();
    const filtered = names.filter((p) => !q || String(p.slot).includes(q) || p.name.toLowerCase().includes(q));
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Ningún preset coincide con el filtro.';
      listEl.appendChild(empty);
      return;
    }
    const method = $('selMethod').value;
    const riskOk = method !== 'sysex' || $('chkRisk').checked;
    const frag = document.createDocumentFragment();
    for (const preset of filtered) {
      const row = document.createElement('div');
      row.className = 'preset-row' + (selectedSlot === preset.slot ? ' selected' : '');

      const slot = document.createElement('span');
      slot.className = 'preset-slot';
      slot.textContent = String(preset.slot).padStart(2, '0');

      const name = document.createElement('span');
      name.className = 'preset-name';
      name.textContent = preset.name || '(sin nombre)';
      name.title = preset.name || '';

      const btn = document.createElement('button');
      btn.className = 'btn tiny preset-select';
      btn.type = 'button';
      btn.textContent = selectedSlot === preset.slot ? 'Enviado' : 'Ir';
      btn.disabled = !isConnected() || busy || !riskOk;
      btn.addEventListener('click', () => selectPreset(preset.slot));

      row.append(slot, name, btn);
      frag.appendChild(row);
    }
    listEl.appendChild(frag);
  }

  function selectPreset(slot) {
    if (busy || !isConnected()) return;
    const method = $('selMethod').value;
    if (method === 'sysex' && !$('chkRisk').checked) {
      toast('Marca la casilla de advertencia para usar la selección SysEx.', 'error');
      return;
    }
    let frame;
    let label;
    if (method === 'pc') {
      const channel = Number($('selChannel').value || 1);
      frame = [0xC0 | ((channel - 1) & 0x0F), slot & 0x7F];
      label = `Program Change · canal ${channel}`;
    } else {
      frame = P.selectPresetFrame(slot);
      label = 'SysEx 11 43';
    }
    try {
      outPort.send(frame);
      addLog('tx', frame, label);
      selectedSlot = slot;
      renderPresetList();
      toast(`Selección enviada al slot ${String(slot).padStart(2, '0')} (${label}). No se modificó ni guardó ningún preset.`, 'ok');
    } catch (err) {
      toast('No se pudo enviar la selección: ' + err.message, 'error');
    }
  }

  async function readActivePatch() {
    if (busy || !isConnected()) return;
    setBusy(true);
    const button = $('btnReadPatch');
    const original = button.textContent;
    button.textContent = 'Leyendo preset…';
    try {
      const frames = await collectRequest(P.buildRequest(0x41), 5000, 500);
      if (!frames.length) throw new Error('El GP-5 no respondió a la lectura del preset activo.');
      const result = P.reassemble(frames);
      const blob = P.largestBlob(result);
      if (!blob) throw new Error('La respuesta no contiene datos reensamblables.');
      const body = P.patchBodyFromBlob(blob);
      const parsed = P.parsePatchBody(body, FX_MAP);
      $('patchMeta').textContent = `${body.length} bytes · ${frames.length} tramas`;
      renderPatch(parsed, body, frames.length);
      toast('Preset activo leído. El cuerpo no incluye el nombre.', 'ok');
    } catch (err) {
      toast('Error leyendo el preset activo: ' + err.message, 'error');
    } finally {
      button.textContent = original;
      setBusy(false);
    }
  }

  function renderPatch(parsed, body, frameCount) {
    const summary = $('patchSummary');
    summary.textContent = '';

    const stats = document.createElement('div');
    stats.className = 'stat-grid';
    const values = [
      ['Volumen', parsed.settings.volume != null ? String(parsed.settings.volume) : '—'],
      ['BPM', parsed.settings.bpm != null ? String(parsed.settings.bpm) : '—'],
      ['Bloques', String(parsed.models.length)],
      ['Máscara', parsed.bypassMask != null ? '0x' + parsed.bypassMask.toString(16).toUpperCase().padStart(8, '0') : '—'],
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
      mod.textContent = model ? (model.module || 'desconocido') : '—';
      const title = document.createElement('span');
      title.textContent = model ? (model.title || model.key) : 'bloque vacío';
      if (model) chip.title = `fxid ${model.key} · registro ${model.index}`;
      chip.append(mod, title);
      chain.appendChild(chip);
    });
    summary.appendChild(chain);

    if (parsed.footswitches) {
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = `Footswitches: fs1=${parsed.footswitches.fs1} · fs2=${parsed.footswitches.fs2}` +
        (parsed.params ? ' · 80 parámetros float leídos' : '');
      summary.appendChild(meta);
    }

    $('patchHex').textContent = P.toHex(body);
  }

  function buildModules() {
    const container = $('modules');
    container.textContent = '';
    for (const mod of MODULES) {
      const row = document.createElement('div');
      row.className = 'module-row';

      const index = document.createElement('span');
      index.className = 'module-index';
      index.textContent = String(mod.index).padStart(2, '0');

      const name = document.createElement('div');
      name.className = 'module-name';
      const strong = document.createElement('strong');
      strong.textContent = mod.name;
      const small = document.createElement('small');
      small.textContent = mod.desc;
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
          const frame = P.moduleFrame(mod.index, on);
          try {
            outPort.send(frame);
            addLog('tx', frame, `${mod.name} ${on ? 'ON' : 'OFF'}`);
            $('moduleStatus').textContent = `${mod.name} → ${on ? 'ON' : 'OFF'} enviado.`;
          } catch (err) {
            toast('No se pudo enviar el módulo: ' + err.message, 'error');
          }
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
      builtFrameError = err.message;
      $('buildPreview').textContent = err.message;
      wrap.classList.add('bad');
    }
    updateControls();
  }

  function sendBuiltFrame() {
    if (busy || !isConnected() || !builtFrame) return;
    try {
      outPort.send(builtFrame);
      addLog('tx', builtFrame);
      toast('Trama enviada.', 'ok');
    } catch (err) {
      toast('No se pudo enviar la trama: ' + err.message, 'error');
    }
  }

  function sendRawFrame() {
    if (busy || !isConnected()) return;
    try {
      const frame = P.parseHex($('rawFrame').value);
      if (!P.isSysEx(frame)) throw new Error('La trama debe comenzar con F0 y terminar con F7.');
      outPort.send(frame);
      addLog('tx', frame);
      toast('Trama SysEx cruda enviada.', 'ok');
    } catch (err) {
      toast('Trama inválida: ' + err.message, 'error');
    }
  }

  function init() {
    buildModules();
    const channel = $('selChannel');
    for (let i = 1; i <= 16; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = String(i);
      channel.appendChild(opt);
    }
    channel.value = '1';

    // clear placeholder + add log placeholder
    emptyLog();
    clearDeviceData();
    $('connInfo').textContent = 'Chrome/Edge de escritorio · Web MIDI con SysEx';
    updateBuildPreview();
    updateControls();

    $('btnConnect').addEventListener('click', connect);
    $('btnDisconnect').addEventListener('click', () => {
      if (busy) return;
      closePorts();
      clearDeviceData();
      $('connInfo').textContent = 'Chrome/Edge de escritorio · Web MIDI con SysEx';
      updateControls();
    });
    $('btnReadNames').addEventListener('click', readNames);
    $('btnReadPatch').addEventListener('click', readActivePatch);
    $('selMethod').addEventListener('change', () => {
      if ($('selMethod').value === 'pc') $('chkRisk').checked = false;
      updateControls();
      renderPresetList();
    });
    $('chkRisk').addEventListener('change', () => { updateControls(); renderPresetList(); });
    $('presetSearch').addEventListener('input', renderPresetList);

    $('btnBuild').addEventListener('click', () => {
      updateBuildPreview();
      toast(builtFrameError ? 'Error: ' + builtFrameError : 'Trama construida.', builtFrameError ? 'error' : 'ok');
    });
    $('btnSendBuilt').addEventListener('click', sendBuiltFrame);
    $('btnSendRaw').addEventListener('click', sendRawFrame);
    ['buildClass', 'buildIndex', 'buildPayload'].forEach((id) => {
      $(id).addEventListener('input', updateBuildPreview);
    });
    document.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        $('buildPayload').value = chip.dataset.example || '';
        updateBuildPreview();
      });
    });
    $('btnClearLog').addEventListener('click', emptyLog);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
