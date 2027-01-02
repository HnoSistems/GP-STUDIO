/* GP SERIE STUDIO 1.8.0 — lectura, selección y edición en vivo por WebMIDI.
 * Las operaciones en vivo no guardan presets en la memoria del pedal.
 *
 * GP-5: consulta de nombres (0x40), patch activo (0x41/0x43), selección por
 * CC#0, toggle de bloque 0x49, modelo 0x47 y parámetro 0x48, según los
 * proyectos GP-5 Studio V1/V2 y la documentación comunitaria. GP-5/GP-50
 * comparten el CRC-8/0x07 y usan la familia de comandos 0x11. 0x47/0x48 son
 * plantillas comunitarias pendientes de validación en USB real.
 *
 * GP-180/GP-150: protocolo de 119 bytes y CRC-8/0x31, con handshake. Además
 * de las consultas, se usan los mensajes 0x3031 (habilitar bloque), 0x3032
 * (cambiar modelo), 0x3033 (cambiar parámetro) y 0x3034 (reordenar bloques),
 * con p=SET (0x00), documentados y probados en vivo por la comunidad GP-150.
 * Falta validarlos en un GP-180 físico.
 *
 * Referencias de protocolo:
 * - rvalladares.com/gp5/sysex (frames de módulos).
 * - drewmerc302/valeton-gp50 (GP-5/GP-50, MIT) y lucanenni/valeton-gp150-editor
 *   (GP-150, mensajes de edición en vivo y formato 1128 B).
 * - majabojarska/Valeton-GP180-Rev-Eng (GPL-3.0), capturas USB GP-180.
 * - helvecioneto/gp5-wc (MIT), plantillas editables GP-5.
 * Este archivo es una implementación propia y mínima para el prototipo.
 */
(function (root) {
  'use strict';

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function bytesOf(value) {
    return value instanceof Uint8Array ? value : Uint8Array.from(value || []);
  }

  function readAscii(bytes, offset, length) {
    let out = '';
    for (let i = 0; i < length && offset + i < bytes.length; i++) {
      const code = bytes[offset + i];
      if (code === 0) break;
      out += String.fromCharCode(code);
    }
    return out;
  }

  function errorMessage(error) {
    return String((error && error.message) || error || 'error desconocido');
  }

  /* ============================================================
     GP-5 — CRC-8/0x07, framing nibble, consultas 0x40 / 0x43
     ============================================================ */

  const GP5_CATSEL = 0x12;

  function gp5Crc8(bytes) {
    let crc = 0;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] & 0xff;
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc & 0x80) ? (((crc << 1) ^ 0x07) & 0xff) : ((crc << 1) & 0xff);
      }
    }
    return crc;
  }

  function gp5BuildFrame(cls, index, payload) {
    const data = Array.from(payload || [], (value) => value & 0xff);
    if (data.length > 255) throw new Error('Payload GP-5 demasiado largo.');
    const body = [cls & 0xff, index & 0xff, data.length, ...data];
    const framed = [gp5Crc8([0x00, ...body]), ...body];
    const out = [0xf0];
    framed.forEach((value) => out.push((value >> 4) & 0x0f, value & 0x0f));
    out.push(0xf7);
    return out;
  }

  function gp5BuildRequest(selector) {
    return gp5BuildFrame(0x01, 0x00, [GP5_CATSEL, selector & 0xff]);
  }

  function gp5DecodeFrame(raw) {
    const data = Array.from(raw || []);
    if (data.length < 4 || data[0] !== 0xf0 || data[data.length - 1] !== 0xf7) return null;
    const nibbles = data.slice(1, -1);
    if (nibbles.length % 2 !== 0) return null;
    const body = [];
    for (let i = 0; i < nibbles.length; i += 2) {
      body.push(((nibbles[i] & 0x0f) << 4) | (nibbles[i + 1] & 0x0f));
    }
    if (body.length < 4) return null;
    const crc = body[0];
    const cls = body[1];
    const index = body[2];
    const length = body[3];
    const payload = body.slice(4, 4 + length);
    const crcOk = payload.length === length && gp5Crc8([0x00, cls, index, length, ...payload]) === crc;
    return { crc: crc, crcOk: crcOk, cls: cls, index: index, length: length, payload: Uint8Array.from(payload) };
  }

  function gp5Reassemble(frames) {
    const byClass = new Map();
    for (const raw of frames || []) {
      const decoded = gp5DecodeFrame(raw);
      if (!decoded || !decoded.crcOk) continue;
      if (!byClass.has(decoded.cls)) byClass.set(decoded.cls, []);
      byClass.get(decoded.cls).push(decoded);
    }
    const blobs = [];
    byClass.forEach((chunks) => {
      chunks.sort((a, b) => a.index - b.index);
      let total = 0;
      chunks.forEach((chunk) => { total += chunk.payload.length; });
      const out = new Uint8Array(total);
      let offset = 0;
      chunks.forEach((chunk) => {
        out.set(chunk.payload, offset);
        offset += chunk.payload.length;
      });
      blobs.push(out);
    });
    blobs.sort((a, b) => b.length - a.length);
    return blobs[0] || null;
  }

  function gp5ParseNames(blob) {
    if (!blob || blob.length !== 2002) {
      throw new Error('El GP-5 devolvió un banco de nombres inesperado (' + (blob ? blob.length : 0) + ' bytes).');
    }
    const names = [];
    for (let i = 2; i + 20 <= blob.length; i += 20) {
      const slot = (blob[i] | (blob[i + 1] << 8) | (blob[i + 2] << 16) | (blob[i + 3] << 24)) >>> 0;
      names.push({ slot: slot, name: readAscii(blob, i + 4, 16) });
    }
    names.sort((a, b) => a.slot - b.slot);
    if (names.length !== 100 || names.some((item, index) => item.slot !== index)) {
      throw new Error('Se esperaban 100 nombres GP-5 (0–99); se obtuvieron ' + names.length + '.');
    }
    return names.map((item) => item.name);
  }

  function gp5ParseActiveSlot(frames) {
    for (const raw of frames || []) {
      const frame = gp5DecodeFrame(raw);
      if (!frame || !frame.crcOk) continue;
      if (frame.length >= 4 && frame.payload[0] === GP5_CATSEL && frame.payload[1] === 0x43) {
        const slot = frame.payload[2];
        if (slot <= 99) return slot;
      }
    }
    return null;
  }

  function gp5FindBytes(haystack, needle, from) {
    outer: for (let i = Math.max(0, from || 0); i <= haystack.length - needle.length; i++) {
      for (let j = 0; j < needle.length; j++) {
        if (haystack[i + j] !== needle[j]) continue outer;
      }
      return i;
    }
    return -1;
  }

  function gp5ParsePatch(blob) {
    let body = bytesOf(blob);
    if (body.length === 468 && body[0] === 0x12 && body[1] === 0x41) body = body.slice(2);
    if (body.length !== 466) {
      throw new Error('Cuerpo de patch GP-5 inesperado (' + body.length + ' bytes; se esperaban 466).');
    }

    const settings = {};
    let offset = 0;
    while (offset + 4 <= body.length) {
      const tag = body[offset] | (body[offset + 1] << 8);
      const length = body[offset + 2] | (body[offset + 3] << 8);
      if (offset + 4 + length > body.length) break;
      if (tag === 0x0001) {
        const part = body.subarray(offset + 4, offset + 4 + length);
        let pos = 0;
        while (pos + 4 <= part.length) {
          const rid = part[pos];
          const group = part[pos + 1];
          const len = part[pos + 2] | (part[pos + 3] << 8);
          if (pos + 4 + len > part.length) break;
          let value = 0;
          for (let k = 0; k < len; k++) value += part[pos + 4 + k] * Math.pow(256, k);
          if (rid === 1 && group === 0x20) settings.volume = value;
          if (rid === 2 && group === 0x20) settings.bpm = value;
          pos += 4 + len;
        }
      }
      offset += 4 + length;
    }

    const models = [];
    const modelsAt = gp5FindBytes(body, [0x03, 0x30, 0x28, 0x00]);
    if (modelsAt >= 0) {
      const base = modelsAt + 4;
      for (let k = 0; k < 10; k++) {
        const off = base + k * 4;
        if (off + 4 > body.length) break;
        const fxid = (body[off] | (body[off + 1] << 8) | (body[off + 2] << 16) | (body[off + 3] << 24)) >>> 0;
        models.push({ index: k, fxid: fxid });
      }
    }

    let order = [];
    const orderAt = gp5FindBytes(body, [0x02, 0x30, 0x0a, 0x00]);
    if (orderAt >= 0) order = Array.from(body.slice(orderAt + 4, orderAt + 14));
    if (order.length !== 10) order = models.map((model) => model.index);
    const chain = order.map((index) => models[index] || null);

    let bypassMask = null;
    const maskAt = gp5FindBytes(body, [0x01, 0x30, 0x04, 0x00]);
    if (maskAt >= 0 && maskAt + 8 <= body.length) {
      bypassMask = (body[maskAt + 4] | (body[maskAt + 5] << 8) | (body[maskAt + 6] << 16) | (body[maskAt + 7] << 24)) >>> 0;
    }

    const params80 = [];
    const paramsAt = gp5FindBytes(body, [0x04, 0x30, 0x40, 0x01]);
    if (paramsAt >= 0 && paramsAt + 4 + 320 <= body.length) {
      const view = new DataView(body.buffer, body.byteOffset + paramsAt + 4, 320);
      for (let i = 0; i < 80; i++) params80.push(view.getFloat32(i * 4, true));
    }

    return {
      body: Uint8Array.from(body),
      models: models,
      order: order,
      chain: chain,
      bypassMask: bypassMask,
      params80: params80,
      settings: settings
    };
  }

  class Gp5Reader {
    constructor(input, output, timing) {
      this.input = input;
      this.output = output;
      this.timing = Object.assign({
        namesTimeoutMs: 6000,
        namesIdleMs: 600,
        slotTimeoutMs: 2500,
        slotIdleMs: 350,
        bodyTimeoutMs: 5000,
        bodyIdleMs: 500,
        editGapMs: 70,
        editSettleMs: 200
      }, timing || {});
      this._collector = null;
      this._onMessage = (event) => {
        const data = Array.from(event.data || []);
        if (this._collector && data.length && data[0] === 0xf0) {
          this._collector.frames.push(data);
        }
      };
      this._opened = false;
    }

    async open() {
      if (this._opened) return;
      this.input.onmidimessage = this._onMessage;
      try {
        if (this.input && typeof this.input.open === 'function') await this.input.open();
        if (this.output && typeof this.output.open === 'function') await this.output.open();
      } catch (error) {
        this.input.onmidimessage = null;
        throw error;
      }
      this._opened = true;
    }

    close() {
      this._opened = false;
      if (this.input) {
        try { this.input.onmidimessage = null; } catch (error) { /* noop */ }
        try { if (typeof this.input.close === 'function') this.input.close(); } catch (error) { /* noop */ }
      }
      if (this.output) {
        try { if (typeof this.output.close === 'function') this.output.close(); } catch (error) { /* noop */ }
      }
    }

    _collect(request, timeoutMs, idleMs) {
      return new Promise((resolve, reject) => {
        if (!this.output) {
          reject(new Error('No hay salida MIDI para el GP-5.'));
          return;
        }
        if (this._collector) {
          reject(new Error('Ya hay una lectura GP-5 en curso.'));
          return;
        }

        const collector = [];
        this._collector = { frames: collector };
        const started = Date.now();
        let last = started;
        let seen = 0;
        let done = false;
        let timer = null;

        const finish = (error) => {
          if (done) return;
          done = true;
          if (timer) clearInterval(timer);
          const frames = collector.slice();
          this._collector = null;
          if (error) reject(error);
          else resolve(frames);
        };

        timer = setInterval(() => {
          const now = Date.now();
          if (collector.length !== seen) {
            seen = collector.length;
            last = now;
          }
          if (seen > 0 && now - last >= idleMs) finish();
          else if (now - started >= timeoutMs) finish();
        }, 40);

        try {
          this.output.send(request);
        } catch (error) {
          finish(error);
        }
      });
    }

    async read() {
      await this.open();

      const nameFrames = await this._collect(
        gp5BuildRequest(0x40),
        this.timing.namesTimeoutMs,
        this.timing.namesIdleMs
      );
      if (!nameFrames.length) throw new Error('El GP-5 no respondió a la lectura de nombres.');
      const names = gp5ParseNames(gp5Reassemble(nameFrames));

      let activeSlot = null;
      let patch = null;
      const warnings = [];
      try {
        const slotFrames = await this._collect(
          gp5BuildRequest(0x43),
          this.timing.slotTimeoutMs,
          this.timing.slotIdleMs
        );
        activeSlot = gp5ParseActiveSlot(slotFrames);
        if (activeSlot === null) warnings.push('No se pudo identificar el patch activo del GP-5.');
      } catch (error) {
        warnings.push('Patch activo GP-5: ' + errorMessage(error));
      }

      // El selector 0x41 entrega el cuerpo del patch activo; el índice de
      // la petición debe ser 0. No se envía ninguna orden de selección.
      try {
        const bodyFrames = await this._collect(
          gp5BuildRequest(0x41),
          this.timing.bodyTimeoutMs,
          this.timing.bodyIdleMs
        );
        if (!bodyFrames.length) throw new Error('el GP-5 no respondió a la lectura del cuerpo.');
        patch = gp5ParsePatch(gp5Reassemble(bodyFrames));
      } catch (error) {
        warnings.push('Cadena GP-5: ' + errorMessage(error));
      }

      return {
        names: names,
        activeSlot: activeSlot,
        activeName: activeSlot === null ? null : names[activeSlot],
        patch: patch,
        firmware: null,
        warnings: warnings
      };
    }

    async readActiveSlot() {
      await this.open();
      const frames = await this._collect(
        gp5BuildRequest(0x43),
        this.timing.slotTimeoutMs,
        this.timing.slotIdleMs
      );
      return gp5ParseActiveSlot(frames);
    }

    async selectPreset(slot, channel) {
      if (!Number.isInteger(slot) || slot < 0 || slot > 99) {
        throw new RangeError('Slot GP-5 fuera de rango: ' + slot);
      }
      const ch = Math.max(1, Math.min(16, Number(channel) || 1));
      await this.open();
      this.output.send([0xb0 | (ch - 1), 0x00, slot & 0x7f]);
      await delay(500);

      const warnings = [];
      let activeSlot = null;
      let patch = null;
      try {
        const slotFrames = await this._collect(
          gp5BuildRequest(0x43),
          this.timing.slotTimeoutMs,
          this.timing.slotIdleMs
        );
        activeSlot = gp5ParseActiveSlot(slotFrames);
        if (activeSlot === null) warnings.push('No se pudo confirmar el patch activo del GP-5.');
      } catch (error) {
        warnings.push('Confirmación GP-5: ' + errorMessage(error));
      }

      try {
        const bodyFrames = await this._collect(
          gp5BuildRequest(0x41),
          this.timing.bodyTimeoutMs,
          this.timing.bodyIdleMs
        );
        if (!bodyFrames.length) throw new Error('el GP-5 no respondió a la lectura del cuerpo.');
        patch = gp5ParsePatch(gp5Reassemble(bodyFrames));
      } catch (error) {
        warnings.push('Cadena GP-5: ' + errorMessage(error));
      }

      return {
        activeSlot: activeSlot,
        patch: patch,
        warnings: warnings
      };
    }

    async readActiveState() {
      await this.open();
      const warnings = [];
      let activeSlot = null;
      let patch = null;

      try {
        const slotFrames = await this._collect(
          gp5BuildRequest(0x43),
          this.timing.slotTimeoutMs,
          this.timing.slotIdleMs
        );
        activeSlot = gp5ParseActiveSlot(slotFrames);
        if (activeSlot === null) warnings.push('No se pudo identificar el patch activo del GP-5.');
      } catch (error) {
        warnings.push('Patch activo GP-5: ' + errorMessage(error));
      }

      try {
        const bodyFrames = await this._collect(
          gp5BuildRequest(0x41),
          this.timing.bodyTimeoutMs,
          this.timing.bodyIdleMs
        );
        if (!bodyFrames.length) throw new Error('el GP-5 no respondió a la lectura del cuerpo.');
        patch = gp5ParsePatch(gp5Reassemble(bodyFrames));
      } catch (error) {
        warnings.push('Cadena GP-5: ' + errorMessage(error));
      }

      if (!patch) throw new Error(warnings.join(' ') || 'No se pudo leer el patch activo del GP-5.');
      return { activeSlot: activeSlot, patch: patch, warnings: warnings };
    }

    async setModulesEnabled(states) {
      const entries = (states || []).map((item) => {
        if (!item || !Number.isInteger(item.index) || item.index < 0 || item.index > 9) {
          throw new RangeError('Bloque GP-5 fuera de rango: ' + (item && item.index));
        }
        return { index: item.index, on: Boolean(item.on) };
      });

      await this.open();
      for (let i = 0; i < entries.length; i++) {
        if (i && this.timing.editGapMs) await delay(this.timing.editGapMs);
        const entry = entries[i];
        this.output.send(gp5BuildFrame(0x01, 0x00, [
          0x11, 0x49,
          entry.index & 0xff, 0x00, 0x00, 0x00,
          entry.on ? 1 : 0,
          0x00, 0x00, 0x00
        ]));
      }
      if (entries.length && this.timing.editSettleMs) {
        await delay(this.timing.editSettleMs);
      }
      return this.readActiveState();
    }

    async setModuleModel(moduleIndex, fxid) {
      if (!Number.isInteger(moduleIndex) || moduleIndex < 0 || moduleIndex > 9) {
        throw new RangeError('Bloque GP-5 fuera de rango: ' + moduleIndex);
      }
      const target = Number(fxid) >>> 0;
      await this.open();
      // 0x47: bloque, bloque y fxid LE32. Plantilla comunitaria de gp5-wc.
      this.output.send(gp5BuildFrame(0x01, 0x00, [
        0x11, 0x47,
        moduleIndex & 0xff, 0x00, 0x00, 0x00,
        moduleIndex & 0xff, 0x00, 0x00, 0x00,
        target & 0xff,
        (target >>> 8) & 0xff,
        (target >>> 16) & 0xff,
        (target >>> 24) & 0xff
      ]));
      if (this.timing.editSettleMs) await delay(this.timing.editSettleMs);
      return this.readActiveState();
    }

    async setParameter(moduleIndex, paramIndex, value) {
      if (!Number.isInteger(moduleIndex) || moduleIndex < 0 || moduleIndex > 9) {
        throw new RangeError('Bloque GP-5 fuera de rango: ' + moduleIndex);
      }
      if (!Number.isInteger(paramIndex) || paramIndex < 0 || paramIndex > 255) {
        throw new RangeError('Parámetro GP-5 fuera de rango: ' + paramIndex);
      }
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new TypeError('Valor de parámetro GP-5 inválido.');
      }
      const floatLE = new Uint8Array(4);
      new DataView(floatLE.buffer).setFloat32(0, value, true);
      await this.open();
      // 0x48: bloque, índice de parámetro y float32 LE. Plantilla de gp5-wc.
      this.output.send(gp5BuildFrame(0x01, 0x00, [
        0x11, 0x48,
        moduleIndex & 0xff, 0x00, 0x00, 0x00,
        paramIndex & 0xff, 0x00, 0x00, 0x00,
        floatLE[0], floatLE[1], floatLE[2], floatLE[3]
      ]));
      if (this.timing.editSettleMs) await delay(this.timing.editSettleMs);
      return this.readActiveState();
    }
  }

  /* ============================================================
     GP-180 / GP-150 — framing 119 bytes, CRC-8/0x31, handshake
     ============================================================ */

  const G18_CHUNK = 119;
  const G18_MAX_MESSAGE = 0x3fff;
  const G18_P = { QUERY: 0x03, SET: 0x00, UPLOAD: 0x01, DONE: 0x09, EVENT: 0x20 };
  const G18_CONTROL = { ACK: 0, HELLO: 1, HELLO_REPLY: 2, RESEND: 3 };
  const G18_CMD = {
    PRESET_NAMES: 0x1010,
    STATE: 0x1070,
    DEVICE_ID: 0x1080,
    GLOBALS: 0x2000,
    PATCH: 0x3011,
    MODULE_ENABLE: 0x3031,
    MODEL_SWAP: 0x3032,
    PARAMETER: 0x3033,
    REORDER: 0x3034
  };
  const G18_HELLO_VERSION = 3;

  function g18Crc8(bytes) {
    let crc = 0;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] & 0xff;
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc & 0x80) ? (((crc << 1) ^ 0x31) & 0xff) : ((crc << 1) & 0xff);
      }
    }
    return crc;
  }

  const g18Lo7 = (value) => value & 0x7f;
  const g18Hi7 = (value) => (value >>> 7) & 0x7f;

  function g18Frame(fields, wire) {
    const body = [...fields, ...wire];
    return Uint8Array.from([0xf0, 0x7f, g18Crc8(body) & 0x7f, ...body, 0xf7]);
  }

  function g18EncodeControl(type, arg, seq, index, extra) {
    return g18Frame(
      [0, 0, type & 0x7f, (arg || 0) & 0x7f, (seq || 0) & 0x7f, (index || 0) & 0x7f],
      extra || []
    );
  }

  function g18EncodePacket(packet) {
    if (packet.total < 1 || packet.total > G18_MAX_MESSAGE) {
      throw new RangeError('Longitud GP-180 fuera de rango.');
    }
    const wire = [];
    for (const value of packet.data) wire.push((value >> 4) & 0x0f, value & 0x0f);
    return g18Frame(
      [
        g18Lo7(packet.total), g18Hi7(packet.total),
        g18Lo7(packet.offset), g18Hi7(packet.offset),
        packet.seq & 0x7f, packet.index & 0x7f
      ],
      wire
    );
  }

  function g18Packetize(message, seq, fromHost) {
    const data = bytesOf(message);
    const packets = [];
    for (let offset = 0, index = 0; offset < data.length; offset += G18_CHUNK, index++) {
      packets.push(g18EncodePacket({
        total: data.length,
        offset: offset,
        seq: seq,
        index: index + (fromHost === false ? 1 : 0),
        data: data.subarray(offset, offset + G18_CHUNK)
      }));
    }
    return packets;
  }

  function g18DecodeFrame(bytes) {
    const frame = bytesOf(bytes);
    if (frame.length < 10 || frame[0] !== 0xf0 || frame[1] !== 0x7f || frame[frame.length - 1] !== 0xf7) return null;
    if ((g18Crc8(frame.subarray(3, frame.length - 1)) & 0x7f) !== frame[2]) return null;
    const total = frame[3] | (frame[4] << 7);
    const seq = frame[7];
    const index = frame[8];
    const rest = frame.subarray(9, frame.length - 1);
    if (total === 0) {
      return {
        kind: 'control',
        type: frame[5],
        arg: frame[6],
        seq: seq,
        index: index,
        extra: Uint8Array.from(rest)
      };
    }
    if (rest.length % 2 !== 0) return null;
    const data = new Uint8Array(rest.length / 2);
    for (let i = 0; i < data.length; i++) {
      const hi = rest[i * 2];
      const lo = rest[i * 2 + 1];
      if (hi > 0x0f || lo > 0x0f) return null;
      data[i] = (hi << 4) | lo;
    }
    return {
      kind: 'packet',
      total: total,
      offset: frame[5] | (frame[6] << 7),
      seq: seq,
      index: index,
      data: data
    };
  }

  function g18EncodeMessage(message) {
    const payload = Array.from(message.payload || [], (value) => value & 0xff);
    const rest = [
      message.p & 0xff,
      (message.t === undefined ? ((message.cmd >>> 12) & 0x0f) : message.t) & 0xff,
      message.cmd & 0xff,
      (message.cmd >>> 8) & 0xff,
      ...payload
    ];
    return Uint8Array.from([
      0x01,
      g18Crc8(rest),
      rest.length & 0xff,
      (rest.length >>> 8) & 0xff,
      ...rest
    ]);
  }

  function g18DecodeMessage(bytes) {
    const b = bytesOf(bytes);
    if (b.length < 8 || b[0] !== 0x01 || (b[2] | (b[3] << 8)) !== b.length - 4) return null;
    return {
      p: b[4],
      t: b[5],
      cmd: b[6] | (b[7] << 8),
      payload: b.subarray(8),
      crcOk: g18Crc8(b.subarray(4)) === b[1]
    };
  }

  function g18QueryMessage(cmd, args) {
    return g18EncodeMessage({
      p: G18_P.QUERY,
      cmd: cmd,
      payload: [cmd & 0xff, (cmd >>> 8) & 0xff, 0x02, 0x00, ...(args || [])]
    });
  }

  function g18EnableMessage(moduleIndex, on) {
    if (!Number.isInteger(moduleIndex) || moduleIndex < 0 || moduleIndex > 11) {
      throw new RangeError('Módulo GP-180 fuera de rango: ' + moduleIndex);
    }
    // Mensaje de 16 bytes documentado por la comunidad GP-150:
    // 01 crc 0c 00 | p=00 t=03 | cmd 30 31 | 31 30 08 00 | módulo | on | 00 00
    return g18EncodeMessage({
      p: G18_P.SET,
      cmd: G18_CMD.MODULE_ENABLE,
      payload: [0x31, 0x30, 0x08, 0x00, moduleIndex & 0xff, on ? 1 : 0, 0, 0]
    });
  }

  function g18ModelSwapMessage(moduleIndex, targetFxid) {
    if (!Number.isInteger(moduleIndex) || moduleIndex < 0 || moduleIndex > 11) {
      throw new RangeError('Módulo GP-180 fuera de rango: ' + moduleIndex);
    }
    if (!Number.isInteger(targetFxid) || targetFxid < 0 || targetFxid > 0xffffffff) {
      throw new RangeError('Fxid GP-180 fuera de rango: ' + targetFxid);
    }
    // 20 bytes: cmd 0x3032, fxid LE32 y módulo (MODULE_FF).
    return g18EncodeMessage({
      p: G18_P.SET,
      cmd: G18_CMD.MODEL_SWAP,
      payload: [
        0x32, 0x30, 0x0c, 0x00,
        targetFxid & 0xff,
        (targetFxid >>> 8) & 0xff,
        (targetFxid >>> 16) & 0xff,
        (targetFxid >>> 24) & 0xff,
        moduleIndex & 0xff,
        0, 0, 0
      ]
    });
  }

  function g18ParamMessage(moduleIndex, algId, value, fxid) {
    if (!Number.isInteger(moduleIndex) || moduleIndex < 0 || moduleIndex > 11) {
      throw new RangeError('Módulo GP-180 fuera de rango: ' + moduleIndex);
    }
    if (!Number.isInteger(algId) || algId < 0 || algId > 255) {
      throw new RangeError('Parámetro GP-180 fuera de rango: ' + algId);
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError('Valor de parámetro GP-180 inválido.');
    }
    const model = Number(fxid) >>> 0;
    const mm = (model >>> 24) & 0xff;
    const t1 = (model >>> 8) & 0xff;
    const t2 = model & 0xff;
    const floatLE = new Uint8Array(4);
    new DataView(floatLE.buffer).setFloat32(0, value, true);

    // 24 bytes: cmd 0x3033, MM/00/T1/T2, f32 LE, módulo y algId.
    return g18EncodeMessage({
      p: G18_P.SET,
      cmd: G18_CMD.PARAMETER,
      payload: [
        0x33, 0x30, 0x10, 0x00,
        mm, 0x00, t1, t2,
        floatLE[0], floatLE[1], floatLE[2], floatLE[3],
        moduleIndex & 0xff,
        algId & 0xff,
        0, 0
      ]
    });
  }

  function g18ReorderMessage(order) {
    const modules = Array.from(order || []);
    if (modules.length !== 12) {
      throw new RangeError('El orden GP-180 debe contener 12 módulos.');
    }
    const seen = new Set();
    modules.forEach((moduleIndex) => {
      if (!Number.isInteger(moduleIndex) || moduleIndex < 0 || moduleIndex > 11) {
        throw new RangeError('Módulo GP-180 fuera de rango en el orden: ' + moduleIndex);
      }
      if (seen.has(moduleIndex)) throw new RangeError('Módulo GP-180 duplicado en el orden: ' + moduleIndex);
      seen.add(moduleIndex);
    });
    // 24 bytes: cmd 0x3034 y los 12 módulos (MODULE_FF) en la cadena.
    // Mismo layout que la comunidad GP-150 usa para reordenar bloques en vivo.
    return g18EncodeMessage({
      p: G18_P.SET,
      cmd: G18_CMD.REORDER,
      payload: [0x34, 0x30, 0x10, 0x00, ...modules]
    });
  }

  function g18NextSeq(seq) {
    return seq >= 0x7f ? 1 : seq + 1;
  }

  class G18Reassembler {
    constructor() {
      this.parts = new Map();
    }

    push(packet) {
      if (packet.offset === 0) {
        this.parts.set(packet.seq, { total: packet.total, bytes: [] });
      }
      const part = this.parts.get(packet.seq);
      if (!part || part.total !== packet.total || packet.offset !== part.bytes.length) return null;
      for (const value of packet.data) part.bytes.push(value);
      if (part.bytes.length < part.total) return null;
      this.parts.delete(packet.seq);
      return { seq: packet.seq, bytes: Uint8Array.from(part.bytes.slice(0, part.total)) };
    }

    pending(seq) {
      const part = this.parts.get(seq);
      return part ? { offset: part.bytes.length, total: part.total } : null;
    }
  }

  function g18ParseNamesPayload(payload) {
    if (!payload || payload.length < 4) throw new Error('Respuesta de nombres GP-180 vacía.');
    const data = payload.subarray(4);
    if (data.length % 20 !== 0) {
      throw new Error('La lista de nombres GP-180 tiene un largo inesperado (' + data.length + ' bytes).');
    }
    const names = [];
    for (let offset = 0; offset + 20 <= data.length; offset += 20) {
      names.push(readAscii(data, offset + 4, 16));
    }
    if (names.length !== 200) {
      throw new Error('Se esperaban 200 nombres GP-180; se obtuvieron ' + names.length + '.');
    }
    return names;
  }

  function g18ParseFirmware(payload) {
    if (!payload || payload.length < 12) return null;
    const data = payload.subarray(4);
    const value = readAscii(data, 0, 8).trim();
    return value ? value.replace(/^V/i, '') : null;
  }

  function g18IsPatchMessage(message) {
    if (!message || message.p !== G18_P.QUERY || message.cmd !== G18_CMD.PATCH) return false;
    const payload = message.payload;
    return payload && payload.length === 1128
      && payload[0] === 0x11 && payload[1] === 0x30
      && payload[2] === 0x64 && payload[3] === 0x04;
  }

  function g18ParsePatchMeta(payload) {
    const slot = (payload[4] | (payload[5] << 8) | (payload[6] << 16) | (payload[7] << 24)) >>> 0;
    return {
      slot: slot < 200 ? slot : null,
      name: readAscii(payload, 0x2c, 72)
    };
  }

  function g18ReadU32(bytes, offset) {
    return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
  }

  function g18ReadU16(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8);
  }

  function g18ParsePatch(payload) {
    const bytes = bytesOf(payload);
    if (bytes.length !== 1128 || bytes[0] !== 0x11 || bytes[1] !== 0x30 || bytes[2] !== 0x64 || bytes[3] !== 0x04) {
      throw new Error('Preset GP-180 inesperado (' + bytes.length + ' bytes).');
    }
    const chain = Array.from(bytes.slice(0x78, 0x78 + 12));
    const blocks = [];
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let index = 0; index < 12; index++) {
      const offset = 0x84 + index * 0x44;
      const params = [];
      for (let p = 0; p < 15; p++) params.push(view.getFloat32(offset + 8 + p * 4, true));
      blocks.push({
        index: index,
        enabled: bytes[offset] === 1,
        fxid: g18ReadU32(bytes, offset + 4),
        params: params
      });
    }
    return {
      slot: g18ReadU32(bytes, 4),
      name: readAscii(bytes, 0x2c, 72),
      tempo: g18ReadU16(bytes, 0x24),
      volume: g18ReadU16(bytes, 0x26),
      chain: chain,
      blocks: blocks,
      raw: Uint8Array.from(bytes)
    };
  }

  class Gp180Reader {
    constructor(input, output, timing) {
      this.input = input;
      this.output = output;
      this.timing = Object.assign({
        frameGapMs: 2,
        helloTimeoutMs: 1500,
        ackTimeoutMs: 1000,
        replyTimeoutMs: 3000,
        patchTimeoutMs: 6000,
        editGapMs: 80,
        editSettleMs: 200,
        resends: 2
      }, timing || {});
      this._acks = new Map();
      this._replies = [];
      this._hello = null;
      this._nextSeq = 0;
      this._sent = new Map();
      this._rx = new G18Reassembler();
      this._opened = false;
      this._onMessage = (event) => this._receive(event.data || []);
    }

    async open() {
      if (this._opened) return;
      this.input.onmidimessage = this._onMessage;
      try {
        if (this.input && typeof this.input.open === 'function') await this.input.open();
        if (this.output && typeof this.output.open === 'function') await this.output.open();
      } catch (error) {
        this.input.onmidimessage = null;
        throw error;
      }
      this._opened = true;
    }

    close() {
      this._opened = false;
      if (this.input) {
        try { this.input.onmidimessage = null; } catch (error) { /* noop */ }
        try { if (typeof this.input.close === 'function') this.input.close(); } catch (error) { /* noop */ }
      }
      if (this.output) {
        try { if (typeof this.output.close === 'function') this.output.close(); } catch (error) { /* noop */ }
      }
      this._hello = null;
    }

    _raw(bytes) {
      this.output.send(bytes);
    }

    _receive(data) {
      const bytes = Uint8Array.from(data || []);
      if (bytes.length < 2 || bytes[0] !== 0xf0) return;
      const frame = g18DecodeFrame(bytes);
      if (!frame) return;

      if (frame.kind === 'control') {
        if (frame.type === G18_CONTROL.ACK) {
          const waiter = this._acks.get(frame.seq);
          if (waiter) waiter.resolve();
        } else if (frame.type === G18_CONTROL.HELLO_REPLY) {
          if (this._hello) this._hello.resolve();
        } else if (frame.type === G18_CONTROL.RESEND) {
          this._resend(frame);
        }
        return;
      }

      const before = this._rx.pending(frame.seq);
      if (before && frame.offset > before.offset) {
        const length = Math.min(G18_CHUNK, before.total - before.offset);
        this._raw(g18EncodeControl(
          G18_CONTROL.RESEND,
          6,
          frame.seq,
          Math.max(0, frame.index - 1),
          [
            1, 0,
            g18Lo7(before.offset), g18Hi7(before.offset),
            g18Lo7(length), g18Hi7(length),
            0, 0
          ]
        ));
      }

      const done = this._rx.push(frame);
      if (!done) return;

      this._raw(g18EncodeControl(G18_CONTROL.ACK, 0, done.seq, 0));
      const message = g18DecodeMessage(done.bytes);
      if (!message || !message.crcOk) return;

      for (let i = 0; i < this._replies.length; i++) {
        const waiter = this._replies[i];
        if (waiter.match(message)) {
          this._replies.splice(i, 1);
          if (waiter.timer) clearTimeout(waiter.timer);
          waiter.resolve(message);
          return;
        }
      }
    }

    _resend(frame) {
      const entry = this._sent.get(frame.seq);
      if (!entry || frame.extra.length < 6) return;
      const offset = frame.extra[2] | (frame.extra[3] << 7);
      const index = Math.floor(offset / G18_CHUNK);
      if (entry.packets[index]) this._raw(entry.packets[index]);
    }

    async _helloHandshake() {
      for (let attempt = 0; attempt <= this.timing.resends; attempt++) {
        const ok = await new Promise((resolve) => {
          let timer = null;
          this._hello = {
            resolve: () => {
              if (timer) clearTimeout(timer);
              this._hello = null;
              resolve(true);
            }
          };
          timer = setTimeout(() => {
            this._hello = null;
            resolve(false);
          }, this.timing.helloTimeoutMs);
          try {
            this._raw(g18EncodeControl(G18_CONTROL.HELLO, G18_HELLO_VERSION, 0, 0));
          } catch (error) {
            clearTimeout(timer);
            this._hello = null;
            resolve(false);
          }
        });
        if (ok) return;
      }
      throw new Error('El GP-180 no respondió al handshake de lectura.');
    }

    async _sendMessage(message) {
      const seq = this._nextSeq;
      this._nextSeq = g18NextSeq(seq);
      const packets = g18Packetize(message, seq, true);
      this._sent.set(seq, { message: message, packets: packets });
      if (this._sent.size > 8) this._sent.delete(this._sent.keys().next().value);

      for (let attempt = 0; attempt <= this.timing.resends; attempt++) {
        let resolveAck = null;
        let timer = null;
        const ack = new Promise((resolve) => {
          resolveAck = resolve;
          timer = setTimeout(() => {
            this._acks.delete(seq);
            resolve(false);
          }, this.timing.ackTimeoutMs);
          this._acks.set(seq, {
            resolve: () => {
              clearTimeout(timer);
              resolveAck(true);
            }
          });
        });

        try {
          for (let i = 0; i < packets.length; i++) {
            if (i && this.timing.frameGapMs) await delay(this.timing.frameGapMs);
            this._raw(packets[i]);
          }
          const acked = await ack;
          this._acks.delete(seq);
          if (acked) return seq;
        } catch (error) {
          clearTimeout(timer);
          this._acks.delete(seq);
          throw error;
        }
      }
      throw new Error('El GP-180 no confirmó (ACK) la consulta de lectura.');
    }

    _query(cmd, args, options) {
      const opts = options || {};
      const match = opts.match || ((message) => message.p === G18_P.QUERY && message.cmd === cmd);
      const timeoutMs = opts.timeoutMs || this.timing.replyTimeoutMs;

      let waiter = null;
      const reply = new Promise((resolve, reject) => {
        waiter = { match: match, resolve: resolve, reject: reject, timer: null };
        this._replies.push(waiter);
      });

      const removeWaiter = () => {
        const index = this._replies.indexOf(waiter);
        if (index >= 0) this._replies.splice(index, 1);
        if (waiter.timer) clearTimeout(waiter.timer);
      };

      return this._sendMessage(g18QueryMessage(cmd, args)).then(() => {
        if (!this._replies.includes(waiter)) return reply;
        waiter.timer = setTimeout(() => {
          removeWaiter();
          waiter.reject(new Error('El GP-180 no respondió a la consulta 0x' + cmd.toString(16) + '.'));
        }, timeoutMs);
        return reply;
      }, (error) => {
        removeWaiter();
        throw error;
      });
    }

    async read() {
      await this.open();
      await this._helloHandshake();

      const warnings = [];
      try {
        await this._query(G18_CMD.STATE, []);
      } catch (error) {
        warnings.push('Estado GP-180: ' + errorMessage(error));
      }

      let firmware = null;
      try {
        const globals = await this._query(G18_CMD.GLOBALS, []);
        firmware = g18ParseFirmware(globals.payload);
        if (!firmware) warnings.push('No se pudo leer el firmware del GP-180.');
      } catch (error) {
        warnings.push('Firmware GP-180: ' + errorMessage(error));
      }

      const namesReply = await this._query(G18_CMD.PRESET_NAMES, []);
      const names = g18ParseNamesPayload(namesReply.payload);

      let activeSlot = null;
      let activeName = null;
      let patch = null;
      try {
        const patchReply = await this._query(
          G18_CMD.PATCH,
          [0xff, 0xff, 0x01],
          { match: g18IsPatchMessage, timeoutMs: this.timing.patchTimeoutMs }
        );
        const meta = g18ParsePatchMeta(patchReply.payload);
        activeSlot = meta.slot;
        activeName = meta.name;
        patch = g18ParsePatch(patchReply.payload);
        if (activeSlot === null) warnings.push('El GP-180 devolvió un patch activo fuera de rango.');
      } catch (error) {
        warnings.push('Patch activo GP-180: ' + errorMessage(error));
      }

      return {
        names: names,
        activeSlot: activeSlot,
        activeName: activeName,
        patch: patch,
        firmware: firmware,
        warnings: warnings
      };
    }

    async readActivePatch() {
      await this.open();
      await this._helloHandshake();
      try {
        await this._query(G18_CMD.STATE, []);
      } catch (error) {
        /* La consulta de estado es opcional para refrescar el patch activo. */
      }
      const reply = await this._query(
        G18_CMD.PATCH,
        [0xff, 0xff, 0x01],
        { match: g18IsPatchMessage, timeoutMs: this.timing.patchTimeoutMs }
      );
      return g18ParsePatch(reply.payload);
    }

    async readStoredPatch(slot) {
      if (!Number.isInteger(slot) || slot < 0 || slot >= 200) {
        throw new RangeError('Slot GP-180 fuera de rango: ' + slot);
      }
      await this.open();
      await this._helloHandshake();
      try {
        await this._query(G18_CMD.STATE, []);
      } catch (error) {
        /* La consulta de estado es opcional para leer un preset almacenado. */
      }
      const reply = await this._query(
        G18_CMD.PATCH,
        [slot & 0xff, (slot >>> 8) & 0xff, 0x01],
        {
          match: (message) => g18IsPatchMessage(message) && g18ReadU32(message.payload, 4) === slot,
          timeoutMs: this.timing.patchTimeoutMs
        }
      );
      return g18ParsePatch(reply.payload);
    }

    async selectStoredPatch(slot) {
      if (!Number.isInteger(slot) || slot < 0 || slot >= 200) {
        throw new RangeError('Slot GP-180 fuera de rango: ' + slot);
      }
      await this.open();
      await this._helloHandshake();
      try {
        await this._query(G18_CMD.STATE, []);
      } catch (error) {
        /* La consulta de estado es opcional para seleccionar un preset. */
      }
      const reply = await this._query(
        G18_CMD.PATCH,
        [slot & 0xff, (slot >>> 8) & 0xff, 0x00],
        {
          match: (message) => g18IsPatchMessage(message) && g18ReadU32(message.payload, 4) === slot,
          timeoutMs: this.timing.patchTimeoutMs
        }
      );
      return g18ParsePatch(reply.payload);
    }

    async setModulesEnabled(states) {
      const entries = (states || []).map((item) => {
        if (!item || !Number.isInteger(item.index) || item.index < 0 || item.index > 11) {
          throw new RangeError('Bloque GP-180 fuera de rango: ' + (item && item.index));
        }
        return { index: item.index, on: Boolean(item.on) };
      });

      await this.open();
      await this._helloHandshake();
      for (let i = 0; i < entries.length; i++) {
        if (i && this.timing.editGapMs) await delay(this.timing.editGapMs);
        const entry = entries[i];
        await this._sendMessage(g18EnableMessage(entry.index, entry.on));
      }
      if (entries.length && this.timing.editSettleMs) {
        await delay(this.timing.editSettleMs);
      }
      return this.readActivePatch();
    }

    async setModuleModel(moduleIndex, targetFxid) {
      await this.open();
      await this._helloHandshake();
      await this._sendMessage(g18ModelSwapMessage(moduleIndex, targetFxid));
      if (this.timing.editSettleMs) await delay(this.timing.editSettleMs);
      return this.readActivePatch();
    }

    async setParameter(moduleIndex, algId, value, fxid) {
      await this.open();
      await this._helloHandshake();
      await this._sendMessage(g18ParamMessage(moduleIndex, algId, value, fxid));
      if (this.timing.editSettleMs) await delay(this.timing.editSettleMs);
      return this.readActivePatch();
    }

    async setChainOrder(order) {
      await this.open();
      await this._helloHandshake();
      await this._sendMessage(g18ReorderMessage(order));
      if (this.timing.editSettleMs) await delay(this.timing.editSettleMs);
      return this.readActivePatch();
    }
  }

  const API = {
    Gp5Reader: Gp5Reader,
    Gp180Reader: Gp180Reader,
    gp5: {
      crc8: gp5Crc8,
      buildFrame: gp5BuildFrame,
      buildRequest: gp5BuildRequest,
      decodeFrame: gp5DecodeFrame,
      reassemble: gp5Reassemble,
      parseNames: gp5ParseNames,
      parseActiveSlot: gp5ParseActiveSlot,
      parsePatch: gp5ParsePatch
    },
    gp180: {
      CHUNK: G18_CHUNK,
      P: G18_P,
      CONTROL: G18_CONTROL,
      CMD: G18_CMD,
      crc8: g18Crc8,
      encodeControl: g18EncodeControl,
      encodePacket: g18EncodePacket,
      packetize: g18Packetize,
      decodeFrame: g18DecodeFrame,
      encodeMessage: g18EncodeMessage,
      decodeMessage: g18DecodeMessage,
      query: g18QueryMessage,
      enableMessage: g18EnableMessage,
      modelSwapMessage: g18ModelSwapMessage,
      paramMessage: g18ParamMessage,
      reorderMessage: g18ReorderMessage,
      reassembler: G18Reassembler,
      parseNames: g18ParseNamesPayload,
      parseFirmware: g18ParseFirmware,
      isPatchMessage: g18IsPatchMessage,
      parsePatchMeta: g18ParsePatchMeta,
      parsePatch: g18ParsePatch
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.GP_MIDI_READ = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
