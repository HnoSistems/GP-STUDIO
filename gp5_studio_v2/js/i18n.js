/* GP-5 Studio — motor de idiomas (español = texto fuente).
 * Los diccionarios viven en globalThis.GP5_LANG_DATA.<código> y usan el texto
 * español como clave. Los nombres propios (presets, efectos, marcas) no se traducen.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'gp5_studio_lang';
  const LANGS = [
    { code: 'es', label: 'Español' },
    { code: 'en', label: 'English' },
    { code: 'pt-BR', label: 'Português (Brasil)' },
    { code: 'fr', label: 'Français' },
    { code: 'de', label: 'Deutsch' },
    { code: 'it', label: 'Italiano' },
    { code: 'ja', label: '日本語' },
    { code: 'ko', label: '한국어' },
    { code: 'zh-Hans', label: '中文 (简体)' },
  ];
  const CODES = new Set(LANGS.map((l) => l.code));
  let current = 'es';
  let selectEl = null;

  function dictionary(lang) {
    const data = root.GP5_LANG_DATA || {};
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
    } catch (err) { /* ignore */ }
    const list = (root.navigator && (root.navigator.languages || [root.navigator.language])) || [];
    for (const candidate of list) {
      const code = normalize(candidate);
      if (code) return code;
    }
    return 'en';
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

  function applyStatic(rootEl) {
    const scope = rootEl || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    scope.querySelectorAll('[data-i18n-placeholder], [data-i18n-title], [data-i18n-aria-label]')
      .forEach(applyAttributes);
  }

  function populateSelect() {
    if (!selectEl) return;
    selectEl.textContent = '';
    for (const lang of LANGS) {
      const opt = document.createElement('option');
      opt.value = lang.code;
      opt.textContent = lang.label;
      opt.lang = lang.code;
      selectEl.appendChild(opt);
    }
    selectEl.value = current;
    selectEl.addEventListener('change', () => {
      setLanguage(selectEl.value, { persist: true });
    });
  }

  function setLanguage(code, options) {
    const next = normalize(code) || 'es';
    current = next;
    document.documentElement.lang = next;
    if (selectEl) selectEl.value = next;
    if (!options || options.persist !== false) {
      try { root.localStorage.setItem(STORAGE_KEY, next); } catch (err) { /* ignore */ }
    }
    applyStatic(document);
    document.dispatchEvent(new CustomEvent('gp5-languagechange', { detail: { lang: next } }));
    return next;
  }

  function init() {
    selectEl = document.getElementById('langSelect');
    if (selectEl) populateSelect();
    setLanguage(detect(), { persist: true });
  }

  root.GP5I18n = {
    LANGS, t, normalize, detect, setLanguage, applyStatic, getLanguage: () => current,
    getLocale: () => current,
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
