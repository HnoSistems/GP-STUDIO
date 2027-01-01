/* GP-5 Web Prototype — protocolo SysEx (sin dependencias).
 * Framing: F0 + cada byte del cuerpo como 2 nibbles (alto, bajo) + F7.
 * Cuerpo: CRC-8 (poly 0x07, init 0, sobre 00, clase, índice, largo, payload),
 *         clase, índice, largo, payload.
 */
(function (root) {
  'use strict';

  const CATSEL = 0x12;
  const MAX_PAYLOAD = 255;

  function tr(source, params) {
    const i = root.GP5I18n;
    return i && typeof i.t === 'function' ? i.t(source, params) : source;
  }

  function crc8(data) {
    let crc = 0;
    for (let i = 0; i < data.length; i++) {
      crc ^= data[i] & 0xFF;
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc & 0x80) ? (((crc << 1) ^ 0x07) & 0xFF) : ((crc << 1) & 0xFF);
      }
    }
    return crc;
  }

  function toHex(bytes) {
    const out = [];
    for (let i = 0; i < bytes.length; i++) out.push(bytes[i].toString(16).padStart(2, '0').toUpperCase());
    return out.join(' ');
  }

  function parseHex(text) {
    let s = String(text).replace(/0x/gi, '').replace(/[\s,;:_-]/g, '');
    if (s.length % 2 !== 0) throw new Error(tr('Número impar de dígitos hexadecimales.'));
    if (/[^0-9a-f]/i.test(s)) throw new Error(tr('Carácter hexadecimal no válido.'));
    const out = [];
    for (let i = 0; i < s.length; i += 2) out.push(parseInt(s.slice(i, i + 2), 16));
    return out;
  }

  function buildFrame(cls, index, payload) {
    const bytes = Array.from(payload || [], b => b & 0xFF);
    if (bytes.length > MAX_PAYLOAD) throw new Error(tr('El payload supera 255 bytes.'));
    const body = [cls & 0xFF, index & 0xFF, bytes.length, ...bytes];
    const framed = [crc8([0x00, ...body]), ...body];
    const out = [0xF0];
    for (const b of framed) out.push((b >> 4) & 0x0F, b & 0x0F);
    out.push(0xF7);
    return out;
  }

  function buildRequest(selector) {
    return buildFrame(0x01, 0x00, [CATSEL, selector & 0xFF]);
  }

  function buildRootPayload(payload) {
    return buildFrame(0x01, 0x00, payload);
  }

  function selectPresetFrame(slot) {
    return buildFrame(0x01, 0x00, [0x11, 0x43, slot & 0x7F, 0x00, 0x00, 0x00]);
  }

  // The GP-5 recalls patches with Control Change CC#0 (value 0-99 = patch 00-99),
  // not with MIDI Program Change. Channel is 1-16.
  function selectPresetCCFrame(slot, channel) {
    const ch = Math.max(1, Math.min(16, Number(channel) || 1));
    return [0xB0 | (ch - 1), 0x00, slot & 0x7F];
  }

  function moduleFrame(moduleIndex, on) {
    return buildFrame(0x01, 0x00, [0x11, 0x49, moduleIndex & 0xFF, 0x00, 0x00, 0x00, on ? 1 : 0, 0x00, 0x00, 0x00]);
  }

  function decodeFrame(raw) {
    const data = Array.from(raw || []);
    if (data.length < 4 || data[0] !== 0xF0 || data[data.length - 1] !== 0xF7) return null;
    const nib = data.slice(1, -1);
    if (nib.length % 2 !== 0) return null;
    const body = [];
    for (let i = 0; i < nib.length; i += 2) body.push(((nib[i] & 0x0F) << 4) | (nib[i + 1] & 0x0F));
    if (body.length < 4) return null;
    const crc = body[0], cls = body[1], index = body[2], length = body[3];
    const payload = body.slice(4, 4 + length);
    const crcOk = payload.length === length && crc8([0x00, cls, index, length, ...payload]) === crc;
    return {
      rawHex: toHex(data), crc, crcOk, cls, index, length,
      payload: Uint8Array.from(payload), payloadHex: toHex(payload),
    };
  }

  function reassemble(rawFrames) {
    const byCmd = new Map();
    let decoded = 0, badCrc = 0;
    for (const raw of rawFrames || []) {
      const d = decodeFrame(raw);
      if (!d) continue;
      if (!d.crcOk) { badCrc++; continue; }
      decoded++;
      if (!byCmd.has(d.cls)) byCmd.set(d.cls, []);
      byCmd.get(d.cls).push({ index: d.index, payload: d.payload });
    }
    const blobs = new Map();
    for (const [cmd, chunks] of byCmd) {
      chunks.sort((a, b) => a.index - b.index);
      let total = 0;
      for (const chunk of chunks) total += chunk.payload.length;
      const out = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) { out.set(chunk.payload, offset); offset += chunk.payload.length; }
      blobs.set(cmd, out);
    }
    return { blobs, decoded, badCrc };
  }

  function largestBlob(result) {
    let best = null;
    for (const blob of result.blobs.values()) if (!best || blob.length > best.length) best = blob;
    return best;
  }

  function findBytes(hay, needle, from = 0) {
    const h = Uint8Array.from(hay);
    outer: for (let i = Math.max(0, from); i <= h.length - needle.length; i++) {
      for (let j = 0; j < needle.length; j++) if (h[i + j] !== needle[j]) continue outer;
      return i;
    }
    return -1;
  }

  function decodeAscii(bytes) {
    let s = '';
    for (const b of bytes) { if (b === 0) break; s += String.fromCharCode(b); }
    return s.replace(/\0/g, '').trim();
  }

  function parseNamesBlob(blob) {
    const a = Uint8Array.from(blob);
    if (a.length !== 2002) throw new Error(tr('Banco de nombres inesperado: {bytes} bytes (se esperaban 2002).', { bytes: a.length }));
    const names = [];
    for (let i = 2; i + 20 <= a.length; i += 20) {
      const slot = (a[i] | (a[i + 1] << 8) | (a[i + 2] << 16) | (a[i + 3] << 24)) >>> 0;
      names.push({ slot, name: decodeAscii(a.slice(i + 4, i + 20)), rawHex: toHex(a.slice(i + 4, i + 20)) });
    }
    return names;
  }

  function parsePatchBody(body, fxMap) {
    const a = Uint8Array.from(body);
    if (a.length !== 466) throw new Error(tr('Cuerpo inesperado: {bytes} bytes (se esperaban 466 para GP-5).', { bytes: a.length }));
    const tags = new Map();
    const tagList = [];
    let off = 0;
    while (off + 4 <= a.length) {
      const tag = a[off] | (a[off + 1] << 8);
      const len = a[off + 2] | (a[off + 3] << 8);
      if (off + 4 + len > a.length) break;
      tags.set(tag, a.slice(off + 4, off + 4 + len));
      tagList.push({ tag, len });
      off += 4 + len;
    }
    const out = {
      bodyLength: a.length, tags: tagList, models: [], order: [], chain: [],
      bypassMask: null, footswitches: null, settings: {}, params: null,
    };
    if (tags.has(0x0001)) {
      const p = tags.get(0x0001);
      let i = 0;
      while (i + 4 <= p.length) {
        const rid = p[i], group = p[i + 1], len = p[i + 2] | (p[i + 3] << 8);
        if (i + 4 + len > p.length) break;
        let value = 0;
        for (let k = 0; k < len; k++) value += p[i + 4 + k] * Math.pow(256, k);
        if (rid === 1 && group === 0x20) out.settings.volume = value;
        else if (rid === 2 && group === 0x20) out.settings.bpm = value;
        i += 4 + len;
      }
    }
    if (tags.has(0x0003)) {
      const t = tags.get(0x0003);
      if (t.length >= 8) out.footswitches = {
        fs1: (t[0] | (t[1] << 8) | (t[2] << 16) | (t[3] << 24)) >>> 0,
        fs2: (t[4] | (t[5] << 8) | (t[6] << 16) | (t[7] << 24)) >>> 0,
      };
    }
    const mi = findBytes(a, [0x03, 0x30, 0x28, 0x00]);
    if (mi >= 0) {
      const base = mi + 4;
      for (let k = 0; k < 10; k++) {
        const r = a.slice(base + k * 4, base + k * 4 + 4);
        if (r.length < 4) break;
        const fxid = ((r[3] << 24) | (r[2] << 16) | (r[1] << 8) | r[0]) >>> 0;
        const key = '0x' + fxid.toString(16).padStart(8, '0');
        let module = '', title = '';
        if (fxMap && fxMap[key]) {
          const parts = String(fxMap[key]).split('|');
          module = parts[0];
          title = parts.slice(1).join('|');
        }
        out.models.push({ index: k, fxid, key, module, title, category: r[3], rawHex: toHex(r) });
      }
    }
    const oi = findBytes(a, [0x02, 0x30, 0x0A, 0x00]);
    if (oi >= 0) out.order = Array.from(a.slice(oi + 4, oi + 14));
    if (out.order.length !== 10) out.order = out.models.map(m => m.index);
    out.chain = out.order.map(i => out.models[i] || null);
    const bi = findBytes(a, [0x01, 0x30, 0x04, 0x00]);
    if (bi >= 0 && bi + 8 <= a.length) out.bypassMask = (a[bi + 4] | (a[bi + 5] << 8) | (a[bi + 6] << 16) | (a[bi + 7] << 24)) >>> 0;
    const pi = findBytes(a, [0x04, 0x30, 0x40, 0x01]);
    if (pi >= 0 && pi + 4 + 320 <= a.length) {
      const dv = new DataView(a.buffer, a.byteOffset + pi + 4, 320);
      const params = [];
      for (let i = 0; i < 80; i++) params.push(dv.getFloat32(i * 4, true));
      out.params = params;
    }
    return out;
  }

  function patchBodyFromBlob(blob) {
    const a = Uint8Array.from(blob);
    if (a.length !== 468 || a[0] !== 0x12 || a[1] !== 0x41) {
      throw new Error(tr('Respuesta de preset inesperada: {bytes} bytes (se esperaban 468 con prefijo 12 41).', { bytes: a.length }));
    }
    return a.slice(2);
  }

  function isSysEx(bytes) {
    return !!bytes && bytes.length >= 2 && bytes[0] === 0xF0 && bytes[bytes.length - 1] === 0xF7;
  }

  // Respuesta a la consulta del patch actual (selector 0x43):
  // payload = 12 43 <slot> 00, con slot 0..99.
  // Basado en el protocolo comunitario de gp5-wc (respuesta USB/BLE de 4 bytes).
  function parseCurrentPatchNumber(rawFrames) {
    for (const raw of rawFrames || []) {
      const d = decodeFrame(raw);
      if (!d || !d.crcOk) continue;
      if (d.length === 4 && d.payload[0] === CATSEL && d.payload[1] === 0x43) {
        const slot = d.payload[2];
        return slot <= 99 ? slot : null;
      }
    }
    return null;
  }

  root.GP5Proto = {
    CATSEL, crc8, toHex, parseHex, buildFrame, buildRequest, buildRootPayload,
    selectPresetFrame, selectPresetCCFrame, moduleFrame, decodeFrame, reassemble, largestBlob, findBytes,
    parseNamesBlob, parsePatchBody, patchBodyFromBlob, isSysEx,
    parseCurrentPatchNumber,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
