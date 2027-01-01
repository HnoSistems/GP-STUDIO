/* GP-5 Studio — color de acento configurable.
 * Acepta HEX o CMYK (aproximación sRGB para pantalla), conserva el color oficial
 * como valor por defecto y persiste la elección en localStorage.
 */
(function (root) {
  'use strict';

  const KEY = 'gp5_studio_accent';
  const FALLBACK = '#39d5c0';
  const WHITE = { r: 255, g: 255, b: 255 };
  const BLACK = { r: 0, g: 0, b: 0 };
  const VARIABLES = [
    '--accent', '--accent2', '--accent-rgb', '--accent2-rgb',
    '--accent-text', '--accent-contrast', '--accent2-soft',
    '--primary-from', '--primary-to', '--primary-from-hover', '--primary-to-hover',
    '--tab-end',
  ];

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function parseHex(value) {
    let s = String(value == null ? '' : value).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return {
      r: parseInt(s.slice(0, 2), 16),
      g: parseInt(s.slice(2, 4), 16),
      b: parseInt(s.slice(4, 6), 16),
    };
  }

  function rgbToHex(rgb) {
    return '#' + [rgb.r, rgb.g, rgb.b]
      .map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'))
      .join('');
  }

  function rgbToCmyk(rgb) {
    const r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
    const k = 1 - Math.max(r, g, b);
    if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
    return {
      c: (1 - r - k) / (1 - k) * 100,
      m: (1 - g - k) / (1 - k) * 100,
      y: (1 - b - k) / (1 - k) * 100,
      k: k * 100,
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
      b: 255 * (1 - yy) * (1 - kk),
    };
  }

  function mix(a, b, t) {
    return {
      r: a.r + (b.r - a.r) * t,
      g: a.g + (b.g - a.g) * t,
      b: a.b + (b.b - a.b) * t,
    };
  }

  function luminance(rgb) {
    const channel = (v) => {
      const x = v / 255;
      return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
  }

  function contrastOn(rgb, dark, light) {
    return luminance(rgb) > 0.45 ? dark : light;
  }

  root.GP5Theme = {
    parseHex, rgbToHex, rgbToCmyk, cmykToRgb, mix, luminance, contrastOn,
    OFFICIAL_FALLBACK: FALLBACK,
  };

  if (typeof document === 'undefined') return;

  const rootStyle = document.documentElement.style;

  function cssAccent() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    return parseHex(raw) || parseHex(FALLBACK);
  }

  function applyCustom(rgb, hex) {
    const accent2 = mix(rgb, WHITE, 0.28);
    const vars = {
      '--accent': hex,
      '--accent2': rgbToHex(accent2),
      '--accent-rgb': `${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}`,
      '--accent2-rgb': `${Math.round(accent2.r)}, ${Math.round(accent2.g)}, ${Math.round(accent2.b)}`,
      '--accent-text': '#f2fffd',
      '--accent-contrast': contrastOn(rgb, '#061513', '#f2fffd'),
      '--accent2-soft': rgbToHex(mix(accent2, WHITE, 0.55)),
      '--primary-from': rgbToHex(mix(rgb, BLACK, 0.55)),
      '--primary-to': rgbToHex(mix(rgb, BLACK, 0.68)),
      '--primary-from-hover': rgbToHex(mix(rgb, BLACK, 0.47)),
      '--primary-to-hover': rgbToHex(mix(rgb, BLACK, 0.60)),
      '--tab-end': rgbToHex(mix(rgb, WHITE, 0.30)),
    };
    for (const [name, value] of Object.entries(vars)) rootStyle.setProperty(name, value);
  }

  function clearCustom() {
    for (const name of VARIABLES) rootStyle.removeProperty(name);
  }

  const officialRgb = cssAccent();
  const officialHex = rgbToHex(officialRgb);

  let saved = null;
  try { saved = root.localStorage.getItem(KEY); } catch (err) { /* ignore */ }
  const savedRgb = saved ? parseHex(saved) : null;
  if (savedRgb) applyCustom(savedRgb, rgbToHex(savedRgb));

  function initUI() {
    const $ = (id) => document.getElementById(id);
    const modal = $('colorModal');
    const colorBtn = $('colorBtn');
    const dot = $('colorBtnDot');
    const picker = $('colorPicker');
    const hexInput = $('colorHex');
    const fields = {
      c: $('colorC'), m: $('colorM'), y: $('colorY'), k: $('colorK'),
    };
    const preview = $('colorPreview');
    const error = $('colorError');
    const applyBtn = $('colorApply');
    const resetBtn = $('colorReset');
    const closeX = $('colorCloseX');
    const closeBtn = $('colorClose');
    if (!modal || !colorBtn || !picker || !hexInput || !applyBtn) return;

    let pendingRgb = null;
    let lastFocus = null;

    function syncDot() {
      if (!dot) return;
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      const rgb = parseHex(raw) || officialRgb;
      dot.style.background = rgbToHex(rgb);
    }

    function setError(on) {
      if (error) error.hidden = !on;
      applyBtn.disabled = on;
    }

    function setPending(rgb, syncCmyk) {
      pendingRgb = rgb;
      const hex = rgbToHex(rgb);
      const cmyk = rgbToCmyk(rgb);
      picker.value = hex;
      hexInput.value = hex.toUpperCase();
      if (syncCmyk) {
        fields.c.value = String(Math.round(cmyk.c));
        fields.m.value = String(Math.round(cmyk.m));
        fields.y.value = String(Math.round(cmyk.y));
        fields.k.value = String(Math.round(cmyk.k));
      }
      if (preview) preview.style.background = hex;
      setError(false);
    }

    function currentRgb() {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      return parseHex(raw) || officialRgb;
    }

    function openModal() {
      lastFocus = document.activeElement;
      setPending(currentRgb(), true);
      modal.hidden = false;
      colorBtn.setAttribute('aria-expanded', 'true');
      try { hexInput.focus(); } catch (err) { /* ignore */ }
    }

    function closeModal() {
      modal.hidden = true;
      colorBtn.setAttribute('aria-expanded', 'false');
      if (lastFocus && typeof lastFocus.focus === 'function') {
        try { lastFocus.focus(); } catch (err) { /* ignore */ }
      }
    }

    function applyPending() {
      if (!pendingRgb || applyBtn.disabled) return;
      const hex = rgbToHex(pendingRgb);
      try {
        if (hex.toLowerCase() === officialHex.toLowerCase()) {
          root.localStorage.removeItem(KEY);
          clearCustom();
        } else {
          root.localStorage.setItem(KEY, hex);
          applyCustom(pendingRgb, hex);
        }
      } catch (err) { /* storage might be unavailable */ }
      syncDot();
      closeModal();
    }

    function resetToOfficial() {
      try { root.localStorage.removeItem(KEY); } catch (err) { /* ignore */ }
      clearCustom();
      syncDot();
      setPending(officialRgb, true);
      closeModal();
    }

    function handleHex() {
      const rgb = parseHex(hexInput.value);
      if (!rgb) { setError(true); return; }
      setPending(rgb, true);
    }

    function handleCmyk() {
      const values = [fields.c.value, fields.m.value, fields.y.value, fields.k.value].map((v) => Number(v));
      const ok = values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100);
      if (!ok) { setError(true); return; }
      setPending(cmykToRgb(values[0], values[1], values[2], values[3]), false);
    }

    colorBtn.setAttribute('aria-haspopup', 'dialog');
    colorBtn.setAttribute('aria-expanded', 'false');
    colorBtn.addEventListener('click', openModal);
    closeX && closeX.addEventListener('click', closeModal);
    closeBtn && closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });
    document.addEventListener('keydown', (ev) => {
      if (!modal.hidden && ev.key === 'Escape') closeModal();
    });
    picker.addEventListener('input', () => {
      const rgb = parseHex(picker.value);
      if (rgb) setPending(rgb, true);
    });
    hexInput.addEventListener('input', handleHex);
    Object.values(fields).forEach((el) => el && el.addEventListener('input', handleCmyk));
    applyBtn.addEventListener('click', applyPending);
    resetBtn && resetBtn.addEventListener('click', resetToOfficial);
    syncDot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI);
  else initUI();
})(typeof globalThis !== 'undefined' ? globalThis : this);
