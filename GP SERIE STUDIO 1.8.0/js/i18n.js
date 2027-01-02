/* GP SERIE STUDIO 1.8.0 — motor de idiomas.
 * Las claves son el texto fuente en español. Los nombres propios
 * (presets, modelos, marcas y siglas de hardware) no se traducen.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'gp_studio_lang';
  const LANGS = [
    { code: 'es', label: 'Español' },
    { code: 'en', label: 'English' },
    { code: 'pt-BR', label: 'Português (Brasil)' },
    { code: 'fr', label: 'Français' },
    { code: 'de', label: 'Deutsch' },
    { code: 'it', label: 'Italiano' },
    { code: 'ja', label: '日本語' },
    { code: 'ko', label: '한국어' },
    { code: 'zh-Hans', label: '中文 (简体)' }
  ];
  const CODES = new Set(LANGS.map((lang) => lang.code));
  let current = 'es';

  function dictionary(lang) {
    const data = root.GP_STUDIO_LANG_DATA || {};
    return data[lang] || {};
  }

  function normalize(code) {
    const raw = String(code || '').trim();
    if (CODES.has(raw)) return raw;
    const lower = raw.toLowerCase();
    if (lower.startsWith('es')) return 'es';
    if (lower.startsWith('en')) return 'en';
    if (lower.startsWith('pt')) return 'pt-BR';
    if (lower.startsWith('fr')) return 'fr';
    if (lower.startsWith('de')) return 'de';
    if (lower.startsWith('it')) return 'it';
    if (lower.startsWith('ja')) return 'ja';
    if (lower.startsWith('ko')) return 'ko';
    if (lower.startsWith('zh')) return 'zh-Hans';
    return null;
  }

  function detect() {
    try {
      const saved = normalize(root.localStorage.getItem(STORAGE_KEY));
      if (saved) return saved;
    } catch (error) { /* ignore */ }
    const list = (root.navigator && (root.navigator.languages || [root.navigator.language])) || [];
    for (const candidate of list) {
      const code = normalize(candidate);
      if (code) return code;
    }
    return 'es';
  }

  function interpolate(text, params) {
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (match, key) =>
      Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match);
  }

  function t(source, params) {
    if (!source) return '';
    if (current !== 'es') {
      const hit = dictionary(current)[source];
      if (hit != null) return interpolate(hit, params);
      const en = dictionary('en')[source];
      if (en != null) return interpolate(en, params);
    }
    return interpolate(source, params);
  }

  function applyAttributes(el) {
    for (const attr of ['placeholder', 'title', 'aria-label']) {
      const key = el.getAttribute('data-i18n-' + attr);
      if (key) el.setAttribute(attr, t(key));
    }
  }

  function applyStatic(scope) {
    const rootEl = scope || document;
    rootEl.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    rootEl.querySelectorAll('[data-i18n-placeholder], [data-i18n-title], [data-i18n-aria-label]')
      .forEach(applyAttributes);
  }

  function populateSelect(selectEl) {
    if (!selectEl) return;
    selectEl.textContent = '';
    for (const lang of LANGS) {
      const option = document.createElement('option');
      option.value = lang.code;
      option.textContent = lang.label;
      option.lang = lang.code;
      selectEl.appendChild(option);
    }
    selectEl.value = current;
    if (selectEl.dataset.i18nBound === 'true') return;
    selectEl.dataset.i18nBound = 'true';
    selectEl.addEventListener('change', () => setLanguage(selectEl.value, { persist: true }));
  }

  function applyLanguage(code, options) {
    const next = normalize(code) || 'es';
    current = next;
    document.documentElement.lang = next;
    document.querySelectorAll('#langSelect, [data-language-select]').forEach(populateSelect);
    if (!options || options.persist !== false) {
      try { root.localStorage.setItem(STORAGE_KEY, next); } catch (error) { /* ignore */ }
    }
    applyStatic(document);
    document.dispatchEvent(new CustomEvent('gp-studio-languagechange', { detail: { lang: next } }));
    return next;
  }

  function setLanguage(code, options) {
    return applyLanguage(code, options);
  }

  function init() {
    applyLanguage(detect(), { persist: true });
  }

  root.GP_STUDIO_I18N = {
    LANGS,
    t,
    normalize,
    detect,
    setLanguage,
    applyStatic,
    getLanguage: () => current,
    getLocale: () => current
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
