/* GP SERIE STUDIO 1.8.0 — fondo oficial, color sólido, URL o imagen local.
 * Usa las utilidades de color de theme.js y persiste en localStorage.
 */
(function (root) {
  'use strict';

  if (typeof document === 'undefined') return;
  const COLOR = root.GP_STUDIO_THEME;
  if (!COLOR) return;

  const KEY = 'gp_studio_appearance';
  const COLOR_BAD = 'Color no válido. Usa un HEX de 3 o 6 dígitos o valores CMYK entre 0 y 100.';
  const URL_BAD = 'URL de imagen no válida.';
  const PICK_IMAGE = 'Elige una imagen.';
  const IMAGE_BAD = 'No se pudo guardar la imagen; prueba una más pequeña.';
  const STORAGE_BAD = 'No se pudo guardar en el almacenamiento del navegador.';

  const official = {
    background: '#07090c'
  };

  function tr(key) {
    const i18n = root.GP_STUDIO_I18N;
    return i18n && typeof i18n.t === 'function' ? i18n.t(key) : key;
  }

  function $(id) { return document.getElementById(id); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function defaultState() {
    return {
      background: { mode: 'official', color: official.background, url: '', image: '', imageName: '' }
    };
  }

  function normalizeColor(value, fallback) {
    const rgb = COLOR.parseHex(value);
    return rgb ? COLOR.rgbToHex(rgb) : fallback;
  }

  function normalizeState(raw) {
    const state = defaultState();
    if (!raw || typeof raw !== 'object') return state;
    const bg = raw.background && typeof raw.background === 'object' ? raw.background : {};
    if (['official', 'color', 'url', 'image'].includes(bg.mode)) state.background.mode = bg.mode;
    state.background.color = normalizeColor(bg.color, state.background.color);
    if (typeof bg.url === 'string') state.background.url = bg.url;
    if (typeof bg.image === 'string' && /^data:image\//.test(bg.image)) state.background.image = bg.image;
    if (typeof bg.imageName === 'string') state.background.imageName = bg.imageName;
    return state;
  }

  function loadSaved() {
    try {
      const raw = JSON.parse(root.localStorage.getItem(KEY) || 'null');
      const clean = normalizeState(raw);
      if (raw && typeof raw === 'object' && Object.prototype.hasOwnProperty.call(raw, 'text')) {
        try { root.localStorage.setItem(KEY, JSON.stringify(clean)); } catch (error) { /* ignore */ }
      }
      return clean;
    } catch (error) {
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
    } catch (error) {
      return '';
    }
  }

  function applyBackground(background) {
    document.body.classList.remove('custom-bg');
    document.documentElement.style.removeProperty('--custom-bg-color');
    document.documentElement.style.removeProperty('--custom-bg-image');
    if (!background || background.mode === 'official') return;

    if (background.mode === 'color') {
      const rgb = COLOR.parseHex(background.color);
      if (!rgb) return;
      document.body.classList.add('custom-bg');
      document.documentElement.style.setProperty('--custom-bg-color', COLOR.rgbToHex(rgb));
      document.documentElement.style.setProperty('--custom-bg-image', 'none');
    } else if (background.mode === 'url') {
      const safe = sanitizeUrl(background.url);
      if (!safe) return;
      document.body.classList.add('custom-bg');
      document.documentElement.style.setProperty('--custom-bg-color', official.background);
      document.documentElement.style.setProperty('--custom-bg-image', 'url("' + safe + '")');
    } else if (background.mode === 'image') {
      if (!background.image || !/^data:image\//.test(background.image)) return;
      document.body.classList.add('custom-bg');
      document.documentElement.style.setProperty('--custom-bg-color', official.background);
      document.documentElement.style.setProperty('--custom-bg-image', 'url("' + background.image + '")');
    }
  }

  function applyState(state) {
    applyBackground(state.background);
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
            let width = Math.max(1, Math.round(originalW * scale));
            let height = Math.max(1, Math.round(originalH * scale));
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) { reject(new Error('canvas')); return; }
            let quality = 0.82;
            let data = '';
            for (let attempt = 0; attempt < 3; attempt += 1) {
              canvas.width = width;
              canvas.height = height;
              ctx.drawImage(img, 0, 0, width, height);
              data = canvas.toDataURL('image/jpeg', quality);
              if (data.length <= 3800000) break;
              quality -= 0.12;
              width = Math.max(1, Math.round(width * 0.78));
              height = Math.max(1, Math.round(height * 0.78));
            }
            if (data.length > 3800000) { reject(new Error('size')); return; }
            resolve(data);
          } catch (error) {
            reject(error);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  let persisted = loadSaved();

  function boot() {
    applyState(persisted);
    initUI();
    document.addEventListener('gp-studio-languagechange', () => {
      const error = $('bgError');
      if (error && !error.hidden) {
        const key = error.dataset.i18nSource;
        if (key) error.textContent = tr(key);
      }
    });
  }

  function initUI() {
    const modeEl = $('bgMode');
    if (!modeEl) return;
    const bgColorGroup = $('bgColorGroup');
    const bgUrlGroup = $('bgUrlGroup');
    const bgImageGroup = $('bgImageGroup');
    const urlInput = $('bgUrl');
    const fileInput = $('bgFile');
    const fileInfo = $('bgFileInfo');
    const errorEl = $('bgError');
    const applyBtn = $('bgApply');
    const resetBtn = $('bgReset');
    if (!applyBtn || !resetBtn) return;

    let state = clone(persisted);
    let fileBusy = false;
    let invalidBg = false;

    function showError(key) {
      if (!errorEl) return;
      errorEl.hidden = !key;
      errorEl.textContent = key ? tr(key) : '';
      if (key) errorEl.dataset.i18nSource = key;
      else delete errorEl.dataset.i18nSource;
    }

    function paintFields(color, syncCmyk) {
      const rgb = COLOR.parseHex(color);
      if (!rgb) return;
      const hex = COLOR.rgbToHex(rgb);
      const picker = $('bgColor');
      const hexInput = $('bgHex');
      if (picker) picker.value = hex;
      if (hexInput) hexInput.value = hex.toUpperCase();
      if (syncCmyk) {
        const cmyk = COLOR.rgbToCmyk(rgb);
        const values = { C: cmyk.c, M: cmyk.m, Y: cmyk.y, K: cmyk.k };
        Object.entries(values).forEach(([suffix, value]) => {
          const input = $('bg' + suffix);
          if (input) input.value = String(Math.round(value));
        });
      }
    }

    function wireEditor() {
      const picker = $('bgColor');
      const hexInput = $('bgHex');
      if (picker) {
        picker.addEventListener('input', () => {
          const rgb = COLOR.parseHex(picker.value);
          if (!rgb) { invalidBg = true; return; }
          invalidBg = false;
          const hex = COLOR.rgbToHex(rgb);
          state.background.color = hex;
          paintFields(hex, true);
          showError('');
        });
      }
      if (hexInput) {
        hexInput.addEventListener('input', () => {
          const rgb = COLOR.parseHex(hexInput.value);
          if (!rgb) { invalidBg = true; return; }
          invalidBg = false;
          const hex = COLOR.rgbToHex(rgb);
          state.background.color = hex;
          paintFields(hex, true);
          showError('');
        });
      }
      ['C', 'M', 'Y', 'K'].forEach((suffix) => {
        const field = $('bg' + suffix);
        if (!field) return;
        field.addEventListener('input', () => {
          const values = ['C', 'M', 'Y', 'K'].map((key) => {
            const input = $('bg' + key);
            return input ? Number(input.value) : NaN;
          });
          if (!values.every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) {
            invalidBg = true;
            return;
          }
          invalidBg = false;
          const rgb = COLOR.cmykToRgb(values[0], values[1], values[2], values[3]);
          const hex = COLOR.rgbToHex(rgb);
          state.background.color = hex;
          paintFields(hex, false);
          showError('');
        });
      });
    }

    function syncMode() {
      state.background.mode = modeEl.value;
      if (bgColorGroup) bgColorGroup.hidden = state.background.mode !== 'color';
      if (bgUrlGroup) bgUrlGroup.hidden = state.background.mode !== 'url';
      if (bgImageGroup) bgImageGroup.hidden = state.background.mode !== 'image';
    }

    function syncAll() {
      modeEl.value = state.background.mode;
      syncMode();
      if (urlInput) urlInput.value = state.background.url || '';
      if (fileInfo) fileInfo.textContent = state.background.imageName || '';
      if (fileInput) fileInput.value = '';
      applyBtn.disabled = fileBusy;
    }

    function fillFields() {
      invalidBg = false;
      paintFields(state.background.color, true);
    }

    function validateActive() {
      if (state.background.mode === 'color' && (invalidBg || !COLOR.parseHex(state.background.color))) {
        showError(COLOR_BAD);
        return false;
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
      } catch (error) {
        showError(STORAGE_BAD);
        return;
      }
      persisted = clone(clean);
      applyState(persisted);
    }

    function resetOfficial() {
      try { root.localStorage.removeItem(KEY); } catch (error) { /* ignore */ }
      persisted = defaultState();
      state = clone(persisted);
      applyState(persisted);
      fillFields();
      syncAll();
      showError('');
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
        if (fileInfo) fileInfo.textContent = file.name || '';
        showError('');
      }).catch(() => {
        state.background.image = '';
        state.background.imageName = '';
        if (fileInfo) fileInfo.textContent = '';
        showError(IMAGE_BAD);
      }).finally(() => {
        fileBusy = false;
        applyBtn.disabled = false;
      });
    }

    modeEl.addEventListener('change', () => { syncMode(); showError(''); });
    if (urlInput) urlInput.addEventListener('input', () => { state.background.url = urlInput.value; showError(''); });
    if (fileInput) {
      fileInput.addEventListener('change', () => {
        handleFile(fileInput.files && fileInput.files[0]);
      });
    }
    wireEditor();
    applyBtn.addEventListener('click', applyPending);
    resetBtn.addEventListener('click', resetOfficial);
    fillFields();
    syncAll();

    function syncUI() {
      state = clone(persisted);
      fillFields();
      syncAll();
      showError('');
    }

    root.GP_STUDIO_APPEARANCE = {
      sync() {
        syncUI();
        const theme = root.GP_STUDIO_APPEARANCE_THEME;
        if (theme && typeof theme.sync === 'function') theme.sync();
      }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
