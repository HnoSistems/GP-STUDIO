/* GP-5 Studio — apariencia: fondo (color, URL o imagen local) y colores de
 * títulos, subtítulos y campos. Usa las utilidades de color de theme.js.
 */
(function (root) {
  'use strict';

  const KEY = 'gp5_studio_appearance';
  const COLOR = root.GP5Theme;
  const t = (source) => {
    const i = root.GP5I18n;
    return i && typeof i.t === 'function' ? i.t(source) : source;
  };

  const COLOR_BAD = 'Color no válido. Usa un HEX de 3 o 6 dígitos o valores CMYK entre 0 y 100.';
  const URL_BAD = 'URL de imagen no válida.';
  const PICK_IMAGE = 'Elige una imagen.';
  const IMAGE_BAD = 'No se pudo guardar la imagen; prueba una más pequeña.';
  const STORAGE_BAD = 'No se pudo guardar en el almacenamiento del navegador.';

  if (typeof document === 'undefined') return;
  if (!COLOR || typeof COLOR.parseHex !== 'function') return;

  const rootEl = document.documentElement;
  const rootStyle = rootEl.style;

  function cssColor(name, fallback) {
    const raw = getComputedStyle(rootEl).getPropertyValue(name).trim();
    const rgb = COLOR.parseHex(raw);
    return rgb ? COLOR.rgbToHex(rgb) : fallback;
  }

  const official = {
    background: cssColor('--bg', '#080b0f'),
    title: cssColor('--text', '#e7eef7'),
    subtitle: cssColor('--muted', '#8da0b7'),
    field: cssColor('--text', '#e7eef7'),
  };

  function defaultState() {
    return {
      background: { mode: 'official', color: official.background, url: '', image: '', imageName: '' },
      text: {
        title: { enabled: false, color: official.title },
        subtitle: { enabled: false, color: official.subtitle },
        field: { enabled: false, color: official.field },
      },
    };
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalizedColor(value, fallback) {
    const rgb = COLOR.parseHex(value);
    return rgb ? COLOR.rgbToHex(rgb) : fallback;
  }

  function normalizeState(raw) {
    const state = defaultState();
    if (!raw || typeof raw !== 'object') return state;
    const bg = raw.background && typeof raw.background === 'object' ? raw.background : {};
    if (['official', 'color', 'url', 'image'].includes(bg.mode)) state.background.mode = bg.mode;
    state.background.color = normalizedColor(bg.color, state.background.color);
    if (typeof bg.url === 'string') state.background.url = bg.url;
    if (typeof bg.image === 'string' && /^data:image\//.test(bg.image)) state.background.image = bg.image;
    if (typeof bg.imageName === 'string') state.background.imageName = bg.imageName;
    for (const role of ['title', 'subtitle', 'field']) {
      const src = raw.text && raw.text[role] && typeof raw.text[role] === 'object' ? raw.text[role] : {};
      state.text[role].enabled = !!src.enabled;
      state.text[role].color = normalizedColor(src.color, state.text[role].color);
    }
    return state;
  }

  function loadSaved() {
    try {
      return normalizeState(JSON.parse(root.localStorage.getItem(KEY) || 'null'));
    } catch (err) {
      return defaultState();
    }
  }

  function sanitizeUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      const base = (root.location && root.location.href) || 'http://localhost/';
      const parsed = new URL(raw, base);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return parsed.href.replace(/["\\\n\r]/g, (ch) => encodeURIComponent(ch));
    } catch (err) {
      return '';
    }
  }

  const TEXT_ROLES = {
    title: { cls: 'custom-title-color', variable: '--title-color' },
    subtitle: { cls: 'custom-subtitle-color', variable: '--subtitle-color' },
    field: { cls: 'custom-field-color', variable: '--field-color' },
  };

  function applyBackground(bg) {
    if (!document.body) return;
    document.body.classList.remove('custom-bg');
    rootStyle.removeProperty('--custom-bg-color');
    rootStyle.removeProperty('--custom-bg-image');
    if (!bg || bg.mode === 'official') return;
    if (bg.mode === 'color') {
      const rgb = COLOR.parseHex(bg.color);
      if (!rgb) return;
      document.body.classList.add('custom-bg');
      rootStyle.setProperty('--custom-bg-color', COLOR.rgbToHex(rgb));
      rootStyle.setProperty('--custom-bg-image', 'none');
    } else if (bg.mode === 'url') {
      const safe = sanitizeUrl(bg.url);
      if (!safe) return;
      document.body.classList.add('custom-bg');
      rootStyle.setProperty('--custom-bg-color', official.background);
      rootStyle.setProperty('--custom-bg-image', `url("${safe}")`);
    } else if (bg.mode === 'image') {
      if (!bg.image || !/^data:image\//.test(bg.image)) return;
      document.body.classList.add('custom-bg');
      rootStyle.setProperty('--custom-bg-color', official.background);
      rootStyle.setProperty('--custom-bg-image', `url("${bg.image}")`);
    }
  }

  function applyText(role, enabled, color) {
    const spec = TEXT_ROLES[role];
    if (!spec) return;
    if (enabled && COLOR.parseHex(color)) {
      rootEl.classList.add(spec.cls);
      rootStyle.setProperty(spec.variable, COLOR.rgbToHex(COLOR.parseHex(color)));
    } else {
      rootEl.classList.remove(spec.cls);
      rootStyle.removeProperty(spec.variable);
    }
  }

  function applyState(state) {
    applyBackground(state.background);
    for (const role of Object.keys(TEXT_ROLES)) applyText(role, state.text[role].enabled, state.text[role].color);
  }

  function imageFileToDataURL(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || '')) { reject(new Error('type')); return; }
      if (file.size > 30 * 1024 * 1024) { reject(new Error('size')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode'));
        img.onload = () => {
          try {
            const originalW = img.naturalWidth || img.width;
            const originalH = img.naturalHeight || img.height;
            if (!originalW || !originalH) { reject(new Error('decode')); return; }
            let scale = Math.min(1, 1920 / Math.max(originalW, originalH));
            let w = Math.max(1, Math.round(originalW * scale));
            let h = Math.max(1, Math.round(originalH * scale));
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) { reject(new Error('canvas')); return; }
            let quality = 0.82;
            let data = '';
            for (let attempt = 0; attempt < 3; attempt++) {
              canvas.width = w;
              canvas.height = h;
              ctx.drawImage(img, 0, 0, w, h);
              data = canvas.toDataURL('image/jpeg', quality);
              if (data.length <= 3800000) break;
              quality -= 0.12;
              w = Math.max(1, Math.round(w * 0.78));
              h = Math.max(1, Math.round(h * 0.78));
            }
            if (data.length > 3800000) { reject(new Error('size')); return; }
            resolve(data);
          } catch (err) {
            reject(err);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const saved = loadSaved();
  let persisted = saved;

  function boot() {
    if (!document.body) return;
    applyState(saved);
    initUI();
    document.addEventListener('gp5-languagechange', () => {
      const err = document.getElementById('bgError');
      if (err && !err.hidden && err.dataset.i18nSource) err.textContent = t(err.dataset.i18nSource);
    });
  }

  function initUI() {
    const $ = (id) => document.getElementById(id);
    const modal = $('bgModal');
    if (!modal) return;

    const button = $('bgBtn');
    const modeEl = $('bgMode');
    const bgColorGroup = $('bgColorGroup');
    const bgUrlGroup = $('bgUrlGroup');
    const bgImageGroup = $('bgImageGroup');
    const urlInput = $('bgUrl');
    const fileInput = $('bgFile');
    const fileInfo = $('bgFileInfo');
    const errorEl = $('bgError');
    const applyBtn = $('bgApply');
    const resetBtn = $('bgReset');
    const closeBtn = $('bgClose');
    const closeX = $('bgCloseX');

    const roleDefs = {
      title: { checkbox: $('ttlOn'), group: $('ttlGroup'), prefix: 'ttl' },
      subtitle: { checkbox: $('subOn'), group: $('subGroup'), prefix: 'sub' },
      field: { checkbox: $('fldOn'), group: $('fldGroup'), prefix: 'fld' },
    };
    const prefixRole = { ttl: 'title', sub: 'subtitle', fld: 'field' };
    const prefixes = ['bg', 'ttl', 'sub', 'fld'];
    const editors = {};
    const invalid = { bg: false, ttl: false, sub: false, fld: false };
    let state = clone(persisted);
    let fileBusy = false;
    let lastErrorKey = '';
    let lastFocus = null;

    function showError(key) {
      lastErrorKey = key || '';
      errorEl.hidden = !key;
      errorEl.textContent = key ? t(key) : '';
      if (key) errorEl.dataset.i18nSource = key;
      else delete errorEl.dataset.i18nSource;
    }

    function targetColor(prefix) {
      if (prefix === 'bg') return state.background.color;
      return state.text[prefixRole[prefix]].color;
    }

    function setTargetColor(prefix, color) {
      if (prefix === 'bg') state.background.color = color;
      else state.text[prefixRole[prefix]].color = color;
    }

    function activeEditor(prefix) {
      if (prefix === 'bg') return state.background.mode === 'color';
      return state.text[prefixRole[prefix]].enabled;
    }

    function paintFields(prefix, color, syncCmyk) {
      const rgb = COLOR.parseHex(color);
      if (!rgb) return;
      const hex = COLOR.rgbToHex(rgb);
      const picker = $(prefix + 'Color');
      const hexInput = $(prefix + 'Hex');
      if (picker) picker.value = hex;
      if (hexInput) hexInput.value = hex.toUpperCase();
      if (syncCmyk) {
        const cmyk = COLOR.rgbToCmyk(rgb);
        const c = $(prefix + 'C'), m = $(prefix + 'M'), y = $(prefix + 'Y'), k = $(prefix + 'K');
        if (c) c.value = String(Math.round(cmyk.c));
        if (m) m.value = String(Math.round(cmyk.m));
        if (y) y.value = String(Math.round(cmyk.y));
        if (k) k.value = String(Math.round(cmyk.k));
      }
    }

    function wireEditor(prefix) {
      const picker = $(prefix + 'Color');
      const hexInput = $(prefix + 'Hex');
      const c = $(prefix + 'C'), m = $(prefix + 'M'), y = $(prefix + 'Y'), k = $(prefix + 'K');
      editors[prefix] = { picker, hexInput, c, m, y, k };
      if (picker) {
        picker.addEventListener('input', () => {
          const rgb = COLOR.parseHex(picker.value);
          if (!rgb) { invalid[prefix] = true; return; }
          invalid[prefix] = false;
          const hex = COLOR.rgbToHex(rgb);
          setTargetColor(prefix, hex);
          paintFields(prefix, hex, true);
          showError('');
        });
      }
      if (hexInput) {
        hexInput.addEventListener('input', () => {
          const rgb = COLOR.parseHex(hexInput.value);
          if (!rgb) { invalid[prefix] = true; return; }
          invalid[prefix] = false;
          const hex = COLOR.rgbToHex(rgb);
          setTargetColor(prefix, hex);
          paintFields(prefix, hex, true);
          showError('');
        });
      }
      for (const field of [c, m, y, k]) {
        if (!field) continue;
        field.addEventListener('input', () => {
          const values = [c.value, m.value, y.value, k.value].map((v) => Number(v));
          if (!values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100)) {
            invalid[prefix] = true;
            return;
          }
          invalid[prefix] = false;
          const rgb = COLOR.cmykToRgb(values[0], values[1], values[2], values[3]);
          const hex = COLOR.rgbToHex(rgb);
          setTargetColor(prefix, hex);
          paintFields(prefix, hex, false);
          showError('');
        });
      }
    }

    function syncMode() {
      state.background.mode = modeEl.value;
      bgColorGroup.hidden = state.background.mode !== 'color';
      bgUrlGroup.hidden = state.background.mode !== 'url';
      bgImageGroup.hidden = state.background.mode !== 'image';
    }

    function syncRoles() {
      for (const role of Object.keys(roleDefs)) {
        const def = roleDefs[role];
        if (def.checkbox) state.text[role].enabled = def.checkbox.checked;
        if (def.group) def.group.hidden = !state.text[role].enabled;
      }
    }

    function syncAll() {
      modeEl.value = state.background.mode;
      syncMode();
      urlInput.value = state.background.url || '';
      for (const role of Object.keys(roleDefs)) {
        if (roleDefs[role].checkbox) roleDefs[role].checkbox.checked = state.text[role].enabled;
      }
      syncRoles();
      fileInfo.textContent = state.background.imageName || '';
      if (fileInput) fileInput.value = '';
      applyBtn.disabled = fileBusy;
    }

    function fillAll() {
      for (const prefix of prefixes) {
        invalid[prefix] = false;
        paintFields(prefix, targetColor(prefix), true);
      }
    }

    function openModal() {
      lastFocus = document.activeElement;
      state = clone(persisted);
      fillAll();
      syncAll();
      showError('');
      modal.hidden = false;
      if (button) button.setAttribute('aria-expanded', 'true');
      try { modeEl.focus(); } catch (err) { /* ignore */ }
    }

    function closeModal() {
      modal.hidden = true;
      if (button) button.setAttribute('aria-expanded', 'false');
      if (lastFocus && typeof lastFocus.focus === 'function') {
        try { lastFocus.focus(); } catch (err) { /* ignore */ }
      }
    }

    function validateActive() {
      if (state.background.mode === 'color' && (invalid.bg || !COLOR.parseHex(state.background.color))) {
        showError(COLOR_BAD);
        return false;
      }
      for (const role of Object.keys(roleDefs)) {
        if (!state.text[role].enabled) continue;
        const prefix = roleDefs[role].prefix;
        if (invalid[prefix] || !COLOR.parseHex(state.text[role].color)) {
          showError(COLOR_BAD);
          return false;
        }
      }
      return true;
    }

    function applyPending() {
      if (fileBusy) return;
      showError('');
      if (!validateActive()) return;

      if (state.background.mode === 'url') {
        const safe = sanitizeUrl(state.background.url);
        if (!safe) { showError(URL_BAD); return; }
        state.background.url = safe;
      }
      if (state.background.mode === 'image') {
        if (!state.background.image || !/^data:image\//.test(state.background.image)) {
          showError(PICK_IMAGE);
          return;
        }
      }

      const clean = clone(state);
      if (clean.background.mode !== 'image') {
        clean.background.image = '';
        clean.background.imageName = '';
      }
      try {
        root.localStorage.setItem(KEY, JSON.stringify(clean));
      } catch (err) {
        showError(STORAGE_BAD);
        return;
      }
      persisted = clone(clean);
      applyState(persisted);
      closeModal();
    }

    function resetOfficial() {
      try { root.localStorage.removeItem(KEY); } catch (err) { /* ignore */ }
      persisted = defaultState();
      state = clone(persisted);
      applyState(persisted);
      closeModal();
    }

    function handleFile(file) {
      if (!file) return;
      if (modeEl.value !== 'image') {
        modeEl.value = 'image';
        syncMode();
      }
      fileBusy = true;
      applyBtn.disabled = true;
      showError('');
      imageFileToDataURL(file).then((data) => {
        state.background.mode = 'image';
        state.background.image = data;
        state.background.imageName = file.name || '';
        fileInfo.textContent = file.name || '';
        showError('');
      }).catch(() => {
        state.background.image = '';
        state.background.imageName = '';
        fileInfo.textContent = '';
        showError(IMAGE_BAD);
      }).finally(() => {
        fileBusy = false;
        applyBtn.disabled = false;
      });
    }

    if (button) {
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', 'false');
      button.addEventListener('click', openModal);
    }
    closeX && closeX.addEventListener('click', closeModal);
    closeBtn && closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });
    document.addEventListener('keydown', (ev) => {
      if (!modal.hidden && ev.key === 'Escape') closeModal();
    });
    modeEl.addEventListener('change', () => { syncMode(); showError(''); });
    urlInput.addEventListener('input', () => { state.background.url = urlInput.value; showError(''); });
    fileInput && fileInput.addEventListener('change', () => {
      handleFile(fileInput.files && fileInput.files[0]);
    });
    for (const role of Object.keys(roleDefs)) {
      const checkbox = roleDefs[role].checkbox;
      if (checkbox) {
        checkbox.addEventListener('change', () => { syncRoles(); showError(''); });
      }
    }
    for (const prefix of prefixes) wireEditor(prefix);
    applyBtn.addEventListener('click', applyPending);
    resetBtn && resetBtn.addEventListener('click', resetOfficial);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
