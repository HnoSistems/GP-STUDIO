/* Local addition (V3): background and text color customization.
 * Background: official default, HEX/CMYK color, image URL or local image.
 * Text colors: optionally customize titles, subtitles and fields separately.
 */
(function (root) {
  'use strict';

  const KEY = 'gp50_appearance';
  const COLOR = root.GP5AccentTheme;
  const COLOR_BAD = 'Invalid color. Use a 3- or 6-digit HEX value or CMYK values from 0 to 100.';
  const URL_BAD = 'Invalid image URL.';
  const PICK_IMAGE = 'Choose an image.';
  const IMAGE_BAD = 'The image could not be saved; try a smaller one.';
  const STORAGE_BAD = 'Could not save to browser storage.';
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
    background: cssColor('--bg', '#15171b'),
    title: cssColor('--text', '#e9eaee'),
    subtitle: cssColor('--muted', '#98a0ac'),
    field: cssColor('--text', '#e9eaee'),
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
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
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
    try { return normalizeState(JSON.parse(root.localStorage.getItem(KEY) || 'null')); }
    catch (err) { return defaultState(); }
  }
  function sanitizeUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      const base = (root.location && root.location.href) || 'http://localhost/';
      const parsed = new URL(raw, base);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return parsed.href.replace(/["\\\n\r]/g, (ch) => encodeURIComponent(ch));
    } catch (err) { return ''; }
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
            const scale = Math.min(1, 1920 / Math.max(originalW, originalH));
            let w = Math.max(1, Math.round(originalW * scale));
            let h = Math.max(1, Math.round(originalH * scale));
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) { reject(new Error('canvas')); return; }
            let quality = 0.82;
            let data = '';
            for (let attempt = 0; attempt < 3; attempt++) {
              canvas.width = w; canvas.height = h;
              ctx.drawImage(img, 0, 0, w, h);
              data = canvas.toDataURL('image/jpeg', quality);
              if (data.length <= 3800000) break;
              quality -= 0.12;
              w = Math.max(1, Math.round(w * 0.78));
              h = Math.max(1, Math.round(h * 0.78));
            }
            if (data.length > 3800000) { reject(new Error('size')); return; }
            resolve(data);
          } catch (err) { reject(err); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const saved = loadSaved();
  let persisted = saved;

  function id(suffix) { return document.getElementById('gp5-bg-' + suffix); }

  function colorFieldsHtml(prefix) {
    const p = prefix ? prefix + '-' : '';
    return `
      <label class="accent-field"><span>Color</span><input id="gp5-bg-${p}color" type="color"></label>
      <label class="accent-field"><span>HEX</span><input id="gp5-bg-${p}hex" type="text" maxlength="7" spellcheck="false" autocomplete="off"></label>
      <label class="accent-field"><span>C %</span><input id="gp5-bg-${p}c" type="number" min="0" max="100" step="1"></label>
      <label class="accent-field"><span>M %</span><input id="gp5-bg-${p}m" type="number" min="0" max="100" step="1"></label>
      <label class="accent-field"><span>Y %</span><input id="gp5-bg-${p}y" type="number" min="0" max="100" step="1"></label>
      <label class="accent-field"><span>K %</span><input id="gp5-bg-${p}k" type="number" min="0" max="100" step="1"></label>`;
  }

  function initUI() {
    if (id('modal') || id('toggle')) return;

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.id = 'gp5-bg-toggle';
    toggle.className = 'theme-toggle';
    toggle.textContent = 'Background';
    toggle.title = 'Background & text';
    toggle.setAttribute('aria-label', 'Background & text');
    toggle.setAttribute('aria-haspopup', 'dialog');
    toggle.setAttribute('aria-expanded', 'false');
    const anchor = document.getElementById('gp5-accent-toggle') || document.getElementById('theme-toggle');
    const nav = document.querySelector('.top-nav');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(toggle, anchor);
    else if (nav) nav.appendChild(toggle);

    const modal = document.createElement('div');
    modal.id = 'gp5-bg-modal';
    modal.className = 'accent-modal';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="accent-dialog appearance-dialog" role="dialog" aria-modal="true" aria-labelledby="gp5-bg-title">
        <div class="accent-head">
          <h2 id="gp5-bg-title">Background &amp; text</h2>
          <button type="button" class="accent-close" id="gp5-bg-close-x" aria-label="Close">×</button>
        </div>
        <h3 class="appearance-section-title">Background</h3>
        <label class="accent-field appearance-mode" for="gp5-bg-mode"><span>Background</span>
          <select id="gp5-bg-mode">
            <option value="official">Official</option>
            <option value="color">Color</option>
            <option value="url">URL</option>
            <option value="image">Local image</option>
          </select>
        </label>
        <div id="gp5-bg-color-group" class="appearance-colors" hidden>${colorFieldsHtml('')}</div>
        <div id="gp5-bg-url-group" hidden>
          <label class="accent-field"><span>URL</span><input class="appearance-url" id="gp5-bg-url" type="url" placeholder="https://…" spellcheck="false" autocomplete="off"></label>
        </div>
        <div id="gp5-bg-image-group" hidden>
          <div class="appearance-file-row">
            <label class="accent-btn"><span>Choose image</span><input id="gp5-bg-file" type="file" accept="image/*" hidden></label>
            <span class="appearance-file-info" id="gp5-bg-file-info"></span>
          </div>
        </div>
        <h3 class="appearance-section-title">Text</h3>
        <div class="appearance-role">
          <label class="appearance-check"><input type="checkbox" id="gp5-bg-ttl-on"> <span>Titles</span></label>
          <div id="gp5-bg-ttl-group" class="appearance-colors" hidden>${colorFieldsHtml('ttl')}</div>
        </div>
        <div class="appearance-role">
          <label class="appearance-check"><input type="checkbox" id="gp5-bg-sub-on"> <span>Subtitles</span></label>
          <div id="gp5-bg-sub-group" class="appearance-colors" hidden>${colorFieldsHtml('sub')}</div>
        </div>
        <div class="appearance-role">
          <label class="appearance-check"><input type="checkbox" id="gp5-bg-fld-on"> <span>Fields</span></label>
          <div id="gp5-bg-fld-group" class="appearance-colors" hidden>${colorFieldsHtml('fld')}</div>
        </div>
        <p class="accent-error" id="gp5-bg-error" hidden></p>
        <div class="accent-actions">
          <button type="button" class="accent-btn primary" id="gp5-bg-apply">Apply</button>
          <button type="button" class="accent-btn" id="gp5-bg-reset">Official values</button>
          <button type="button" class="accent-btn" id="gp5-bg-close">Close</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const modeEl = id('mode');
    const bgColorGroup = id('color-group');
    const bgUrlGroup = id('url-group');
    const bgImageGroup = id('image-group');
    const urlInput = id('url');
    const fileInput = id('file');
    const fileInfo = id('file-info');
    const errorEl = id('error');
    const applyBtn = id('apply');
    const resetBtn = id('reset');

    const roleDefs = {
      title: { checkbox: id('ttl-on'), group: id('ttl-group'), prefix: 'ttl' },
      subtitle: { checkbox: id('sub-on'), group: id('sub-group'), prefix: 'sub' },
      field: { checkbox: id('fld-on'), group: id('fld-group'), prefix: 'fld' },
    };
    const prefixRole = { ttl: 'title', sub: 'subtitle', fld: 'field' };
    const prefixes = ['bg', 'ttl', 'sub', 'fld'];
    const invalid = { bg: false, ttl: false, sub: false, fld: false };
    let state = clone(persisted);
    let fileBusy = false;
    let lastFocus = null;

    function fieldId(prefix, suffix) {
      return id(prefix === 'bg' ? suffix : prefix + '-' + suffix);
    }
    function showError(key) {
      errorEl.hidden = !key;
      errorEl.textContent = key || '';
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
      const picker = fieldId(prefix, 'color');
      const hexInput = fieldId(prefix, 'hex');
      if (picker) picker.value = hex;
      if (hexInput) hexInput.value = hex.toUpperCase();
      if (syncCmyk) {
        const cmyk = COLOR.rgbToCmyk(rgb);
        const fields = { c: fieldId(prefix, 'c'), m: fieldId(prefix, 'm'), y: fieldId(prefix, 'y'), k: fieldId(prefix, 'k') };
        for (const key of Object.keys(fields)) if (fields[key]) fields[key].value = String(Math.round(cmyk[key]));
      }
    }
    function wireEditor(prefix) {
      const picker = fieldId(prefix, 'color');
      const hexInput = fieldId(prefix, 'hex');
      const c = fieldId(prefix, 'c'), m = fieldId(prefix, 'm'), y = fieldId(prefix, 'y'), k = fieldId(prefix, 'k');
      if (picker) picker.addEventListener('input', () => {
        const rgb = COLOR.parseHex(picker.value);
        if (!rgb) { invalid[prefix] = true; return; }
        invalid[prefix] = false;
        const hex = COLOR.rgbToHex(rgb);
        setTargetColor(prefix, hex);
        paintFields(prefix, hex, true);
        showError('');
      });
      if (hexInput) hexInput.addEventListener('input', () => {
        const rgb = COLOR.parseHex(hexInput.value);
        if (!rgb) { invalid[prefix] = true; return; }
        invalid[prefix] = false;
        const hex = COLOR.rgbToHex(rgb);
        setTargetColor(prefix, hex);
        paintFields(prefix, hex, true);
        showError('');
      });
      for (const field of [c, m, y, k]) {
        if (!field) continue;
        field.addEventListener('input', () => {
          const values = [c.value, m.value, y.value, k.value].map((v) => Number(v));
          if (!values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100)) { invalid[prefix] = true; return; }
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
      for (const role of Object.keys(roleDefs)) if (roleDefs[role].checkbox) roleDefs[role].checkbox.checked = state.text[role].enabled;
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
      toggle.setAttribute('aria-expanded', 'true');
      try { modeEl.focus(); } catch (err) { /* ignore */ }
    }
    function closeModal() {
      modal.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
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
        if (!state.background.image || !/^data:image\//.test(state.background.image)) { showError(PICK_IMAGE); return; }
      }
      const clean = clone(state);
      if (clean.background.mode !== 'image') {
        clean.background.image = '';
        clean.background.imageName = '';
      }
      try { root.localStorage.setItem(KEY, JSON.stringify(clean)); }
      catch (err) { showError(STORAGE_BAD); return; }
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

    toggle.addEventListener('click', openModal);
    id('close-x').addEventListener('click', closeModal);
    id('close').addEventListener('click', closeModal);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });
    document.addEventListener('keydown', (ev) => { if (!modal.hidden && ev.key === 'Escape') closeModal(); });
    modeEl.addEventListener('change', () => { syncMode(); showError(''); });
    urlInput.addEventListener('input', () => { state.background.url = urlInput.value; showError(''); });
    fileInput.addEventListener('change', () => handleFile(fileInput.files && fileInput.files[0]));
    for (const role of Object.keys(roleDefs)) {
      const checkbox = roleDefs[role].checkbox;
      if (checkbox) checkbox.addEventListener('change', () => { syncRoles(); showError(''); });
    }
    for (const prefix of prefixes) wireEditor(prefix);
    applyBtn.addEventListener('click', applyPending);
    resetBtn.addEventListener('click', resetOfficial);
  }

  function boot() {
    if (!document.body) return;
    applyState(saved);
    initUI();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
