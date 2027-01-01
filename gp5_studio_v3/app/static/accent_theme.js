/* Local addition (V3): accent color picker with HEX/CMYK input.
 * Keeps the upstream accent as the official default and stores the selected
 * color in localStorage. CMYK is an approximate sRGB conversion for screen use.
 */
(function (root) {
  'use strict';

  const KEY = 'gp50_accent';
  const FALLBACK = '#d0342f';

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function parseHex(value) {
    let s = String(value == null ? '' : value).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
  }

  function rgbToHex(rgb) {
    return '#' + [rgb.r, rgb.g, rgb.b]
      .map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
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

  function luminance(rgb) {
    const channel = (v) => {
      const x = v / 255;
      return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
  }

  root.GP5AccentTheme = { parseHex, rgbToHex, rgbToCmyk, cmykToRgb, luminance };
  if (typeof document === 'undefined') return;

  const rootStyle = document.documentElement.style;

  function currentAccentRgb() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    return parseHex(raw) || parseHex(FALLBACK);
  }

  function applyCustom(rgb) {
    const hex = rgbToHex(rgb);
    rootStyle.setProperty('--accent', hex);
    rootStyle.setProperty('--accent-text', luminance(rgb) > 0.45 ? '#101318' : '#ffffff');
  }

  function clearCustom() {
    rootStyle.removeProperty('--accent');
    rootStyle.removeProperty('--accent-text');
  }

  const officialRgb = currentAccentRgb();
  const officialHex = rgbToHex(officialRgb);

  let saved = null;
  try { saved = root.localStorage.getItem(KEY); } catch (err) { /* ignore */ }
  const savedRgb = saved ? parseHex(saved) : null;
  if (savedRgb) applyCustom(savedRgb);

  function initUI() {
    if (document.getElementById('gp5-accent-toggle')) return;

    const toggle = document.getElementById('theme-toggle');
    const nav = document.querySelector('.top-nav');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'gp5-accent-toggle';
    btn.className = 'theme-toggle accent-toggle';
    btn.title = 'Accent color';
    btn.setAttribute('aria-label', 'Accent color');
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span class="accent-dot" aria-hidden="true"></span><span>Color</span>';
    if (toggle && toggle.parentNode) toggle.parentNode.insertBefore(btn, toggle);
    else if (nav) nav.appendChild(btn);

    const modal = document.createElement('div');
    modal.id = 'gp5-accent-modal';
    modal.className = 'accent-modal';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="accent-dialog" role="dialog" aria-modal="true" aria-labelledby="gp5-accent-title">
        <div class="accent-head">
          <h2 id="gp5-accent-title">Accent color</h2>
          <button type="button" class="accent-close" id="gp5-accent-close-x" aria-label="Close">×</button>
        </div>
        <p class="accent-hint">Pick a color via HEX or CMYK. CMYK is approximated for the screen; the official color remains by default.</p>
        <div class="accent-row">
          <label class="accent-field" for="gp5-accent-picker"><span>Color</span><input id="gp5-accent-picker" type="color" value="${officialHex}"></label>
          <label class="accent-field" for="gp5-accent-hex"><span>HEX</span><input id="gp5-accent-hex" type="text" maxlength="7" spellcheck="false" autocomplete="off"></label>
        </div>
        <div class="accent-cmyk">
          <label class="accent-field" for="gp5-accent-c"><span>C %</span><input id="gp5-accent-c" type="number" min="0" max="100" step="1"></label>
          <label class="accent-field" for="gp5-accent-m"><span>M %</span><input id="gp5-accent-m" type="number" min="0" max="100" step="1"></label>
          <label class="accent-field" for="gp5-accent-y"><span>Y %</span><input id="gp5-accent-y" type="number" min="0" max="100" step="1"></label>
          <label class="accent-field" for="gp5-accent-k"><span>K %</span><input id="gp5-accent-k" type="number" min="0" max="100" step="1"></label>
        </div>
        <div class="accent-preview">
          <span class="accent-field">Preview</span>
          <span class="accent-swatch" id="gp5-accent-swatch" aria-hidden="true"></span>
        </div>
        <p class="accent-error" id="gp5-accent-error" hidden>Invalid color. Use a 3- or 6-digit HEX value or CMYK values from 0 to 100.</p>
        <div class="accent-actions">
          <button type="button" class="accent-btn primary" id="gp5-accent-apply">Apply</button>
          <button type="button" class="accent-btn" id="gp5-accent-reset">Official color</button>
          <button type="button" class="accent-btn" id="gp5-accent-close">Close</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const $ = (id) => document.getElementById(id);
    const picker = $('gp5-accent-picker');
    const hexInput = $('gp5-accent-hex');
    const fields = { c: $('gp5-accent-c'), m: $('gp5-accent-m'), y: $('gp5-accent-y'), k: $('gp5-accent-k') };
    const preview = $('gp5-accent-swatch');
    const error = $('gp5-accent-error');
    const applyBtn = $('gp5-accent-apply');
    let pendingRgb = null;
    let lastFocus = null;

    function syncDot() {
      const rgb = currentAccentRgb();
      const dot = btn.querySelector('.accent-dot');
      if (dot) dot.style.background = rgbToHex(rgb);
    }

    function setError(on) {
      error.hidden = !on;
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
      preview.style.background = hex;
      setError(false);
    }

    function openModal() {
      lastFocus = document.activeElement;
      setPending(currentAccentRgb(), true);
      modal.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      try { hexInput.focus(); } catch (err) { /* ignore */ }
    }

    function closeModal() {
      modal.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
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
          applyCustom(pendingRgb);
        }
      } catch (err) { /* ignore */ }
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

    btn.addEventListener('click', openModal);
    $('gp5-accent-close-x').addEventListener('click', closeModal);
    $('gp5-accent-close').addEventListener('click', closeModal);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });
    document.addEventListener('keydown', (ev) => { if (!modal.hidden && ev.key === 'Escape') closeModal(); });
    picker.addEventListener('input', () => {
      const rgb = parseHex(picker.value);
      if (rgb) setPending(rgb, true);
    });
    hexInput.addEventListener('input', handleHex);
    Object.values(fields).forEach((el) => el.addEventListener('input', handleCmyk));
    applyBtn.addEventListener('click', applyPending);
    $('gp5-accent-reset').addEventListener('click', resetToOfficial);
    syncDot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI);
  else initUI();
})(typeof globalThis !== 'undefined' ? globalThis : this);
