/* GP SERIE STUDIO 1.8.0 — temas visuales.
 * Cuatro modelos de unidad y siete colores compartidos, aplicados en vivo
 * y guardados en localStorage. La paleta también sirve como utilidad de color
 * para el fondo de la pestaña Fondo.
 */
(function (root) {
  'use strict';

  const MODEL_KEY = 'gp_studio_model';
  const COLOR_KEY = 'gp_studio_theme';

  const MODELS = [
    { id: 'default', labelKey: 'Default' },
    { id: 'rack', labelKey: 'Rack' },
    { id: 'floor', labelKey: 'Pedalera de piso' },
    { id: 'modular', labelKey: 'Sistema modular' }
  ];

  const COLORS = [
    { id: 'silver', labelKey: 'Plateado', dot: '#dfe8f2' },
    { id: 'white', labelKey: 'Blanco', dot: '#2f6fff' },
    { id: 'blue', labelKey: 'Azul', dot: '#67b8ff' },
    { id: 'green', labelKey: 'Verde', dot: '#8be5a8' },
    { id: 'gold', labelKey: 'Dorado', dot: '#d6b25e' },
    { id: 'pink', labelKey: 'Rosado', dot: '#ff86bf' },
    { id: 'orange', labelKey: 'Naranja', dot: '#ff8a3a' }
  ];

  const WHITE = { r: 255, g: 255, b: 255 };

  function clamp(value, lo, hi) { return Math.min(hi, Math.max(lo, value)); }

  function parseHex(value) {
    let s = String(value == null ? '' : value).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return {
      r: parseInt(s.slice(0, 2), 16),
      g: parseInt(s.slice(2, 4), 16),
      b: parseInt(s.slice(4, 6), 16)
    };
  }

  function rgbToHex(rgb) {
    return '#' + [rgb.r, rgb.g, rgb.b]
      .map((value) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0'))
      .join('');
  }

  function rgba(rgb, alpha) {
    return 'rgba(' + Math.round(rgb.r) + ', ' + Math.round(rgb.g) + ', ' + Math.round(rgb.b) + ', ' + alpha + ')';
  }

  function rgbToCmyk(rgb) {
    const r = rgb.r / 255;
    const g = rgb.g / 255;
    const b = rgb.b / 255;
    const k = 1 - Math.max(r, g, b);
    if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
    return {
      c: (1 - r - k) / (1 - k) * 100,
      m: (1 - g - k) / (1 - k) * 100,
      y: (1 - b - k) / (1 - k) * 100,
      k: k * 100
    };
  }

  function cmykToRgb(c, m, y, k) {
    const cc = clamp(Number(c) / 100, 0, 1);
    const mm = clamp(Number(m) / 100, 0, 1);
    const yy = clamp(Number(y) / 100, 0, 1);
    const kk = clamp(Number(k) / 100, 0, 1);
    return {
      r: 255 * (1 - cc) * (1 - kk),
      g: 255 * (1 - mm) * (1 - kk),
      b: 255 * (1 - yy) * (1 - kk)
    };
  }

  function mix(a, b, amount) {
    return {
      r: a.r + (b.r - a.r) * amount,
      g: a.g + (b.g - a.g) * amount,
      b: a.b + (b.b - a.b) * amount
    };
  }

  root.GP_STUDIO_THEME = {
    parseHex,
    rgbToHex,
    rgba,
    rgbToCmyk,
    cmykToRgb,
    mix,
    WHITE
  };

  if (typeof document === 'undefined') return;

  const $ = (id) => document.getElementById(id);
  let currentModel = MODELS[0].id;
  let currentColor = COLORS[0].id;

  function tr(key, params) {
    const i18n = root.GP_STUDIO_I18N;
    return i18n && typeof i18n.t === 'function' ? i18n.t(key, params) : key;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function findModel(id) {
    return MODELS.find((model) => model.id === id) || null;
  }

  function findColor(id) {
    return COLORS.find((color) => color.id === id) || null;
  }

  function modelLabel(id) {
    const model = findModel(id) || MODELS[0];
    return tr(model.labelKey);
  }

  function colorLabel(id) {
    const color = findColor(id) || COLORS[0];
    return tr(color.labelKey);
  }

  function imagePath(modelId, colorId) {
    return 'docs/themes/models/' + modelId + '/' + colorId + '.png';
  }

  function readSaved() {
    let model = null;
    let color = null;
    try {
      model = root.localStorage.getItem(MODEL_KEY);
      color = root.localStorage.getItem(COLOR_KEY);
    } catch (error) { /* ignore */ }
    return {
      model: findModel(model) ? model : MODELS[0].id,
      color: findColor(color) ? color : COLORS[0].id
    };
  }

  function syncUI() {
    const modelGrid = $('themeModelGrid');
    const gallery = $('themeGallery');
    const hint = $('themeGalleryHint');
    const dot = document.querySelector('.settings-color-dot');

    if (dot) dot.style.background = (findColor(currentColor) || COLORS[0]).dot;

    if (modelGrid) {
      modelGrid.innerHTML = MODELS.map((model) => {
        const active = model.id === currentModel;
        const label = modelLabel(model.id);
        return '<button type="button" class="theme-model-card' + (active ? ' is-active' : '') + '"'
          + ' data-theme-model="' + model.id + '"'
          + ' aria-pressed="' + String(active) + '"'
          + ' title="' + escapeHtml(label) + '">'
          + '<img src="' + escapeHtml(imagePath(model.id, currentColor)) + '" alt="' + escapeHtml(label + ' · ' + colorLabel(currentColor)) + '" loading="lazy" draggable="false">'
          + '<span class="theme-card-label"><span>' + escapeHtml(label) + '</span><span class="theme-card-mark" aria-hidden="true"></span></span>'
          + '</button>';
      }).join('');
    }

    if (gallery) {
      gallery.innerHTML = COLORS.map((color) => {
        const active = color.id === currentColor;
        const label = colorLabel(color.id);
        return '<button type="button" class="theme-color-card' + (active ? ' is-active' : '') + '"'
          + ' data-theme-color="' + color.id + '"'
          + ' aria-pressed="' + String(active) + '"'
          + ' title="' + escapeHtml(modelLabel(currentModel) + ' · ' + label) + '">'
          + '<img src="' + escapeHtml(imagePath(currentModel, color.id)) + '" alt="' + escapeHtml(modelLabel(currentModel) + ' · ' + label) + '" loading="lazy" draggable="false">'
          + '<span class="theme-card-label"><span>' + escapeHtml(label) + '</span><span class="theme-card-mark" aria-hidden="true"></span></span>'
          + '</button>';
      }).join('');
    }

    if (hint) {
      hint.textContent = tr('{model} · {count} colores', {
        model: modelLabel(currentModel),
        count: COLORS.length
      });
    }
  }

  function apply(modelId, colorId, persist) {
    const model = findModel(modelId) || findModel(currentModel) || MODELS[0];
    const color = findColor(colorId) || findColor(currentColor) || COLORS[0];
    currentModel = model.id;
    currentColor = color.id;
    if (document.body) {
      document.body.dataset.model = currentModel;
      document.body.dataset.theme = currentColor;
    }
    if (persist) {
      try {
        root.localStorage.setItem(MODEL_KEY, currentModel);
        root.localStorage.setItem(COLOR_KEY, currentColor);
      } catch (error) { /* ignore */ }
    }
    syncUI();
  }

  function init() {
    const modelGrid = $('themeModelGrid');
    const gallery = $('themeGallery');
    if (!document.body) return;

    const saved = readSaved();
    apply(saved.model, saved.color, false);

    if (modelGrid) {
      modelGrid.addEventListener('click', (event) => {
        const button = event.target.closest('[data-theme-model]');
        if (!button) return;
        apply(button.dataset.themeModel, currentColor, true);
      });
    }

    if (gallery) {
      gallery.addEventListener('click', (event) => {
        const button = event.target.closest('[data-theme-color]');
        if (!button) return;
        apply(currentModel, button.dataset.themeColor, true);
      });
    }

    document.addEventListener('gp-studio-languagechange', () => {
      syncUI();
    });
  }

  root.GP_STUDIO_APPEARANCE_THEME = {
    sync: syncUI,
    apply,
    current: () => ({ model: currentModel, color: currentColor })
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
