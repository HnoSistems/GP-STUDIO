/* Ayuda de GP5-STUDIO V1: menú de descarga y manual modal. */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  function initHelp() {
    const button = document.getElementById('helpBtn');
    const menu = document.getElementById('helpMenu');
    const openButton = document.getElementById('helpOpen');
    const downloadLink = document.getElementById('helpDownload');
    const modal = document.getElementById('helpModal');
    const body = document.getElementById('helpBody');
    const closeX = document.getElementById('helpCloseX');
    const closeButton = document.getElementById('helpClose');
    if (!button || !menu || !openButton || !downloadLink || !modal || !body) return;

    const wrap = button.closest('.help-wrap');
    let lastFocus = null;

    function openMenu() {
      menu.hidden = false;
      button.setAttribute('aria-expanded', 'true');
    }
    function closeMenu(focusButton) {
      if (menu.hidden) return;
      menu.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (focusButton) {
        try { button.focus(); } catch (err) { /* ignore */ }
      }
    }
    function openModal() {
      closeMenu(false);
      lastFocus = button;
      modal.hidden = false;
      document.body.classList.add('help-open');
      body.scrollTop = 0;
      try { (closeX || body).focus(); } catch (err) { /* ignore */ }
    }
    function closeModal() {
      if (modal.hidden) return;
      modal.hidden = true;
      document.body.classList.remove('help-open');
      if (lastFocus && typeof lastFocus.focus === 'function') {
        try { lastFocus.focus(); } catch (err) { /* ignore */ }
      }
    }

    button.addEventListener('click', () => {
      if (menu.hidden) openMenu();
      else closeMenu(false);
    });
    downloadLink.addEventListener('click', () => closeMenu(false));
    openButton.addEventListener('click', openModal);
    if (closeX) closeX.addEventListener('click', closeModal);
    if (closeButton) closeButton.addEventListener('click', closeModal);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });
    document.addEventListener('click', (ev) => {
      if (menu.hidden) return;
      if (wrap && wrap.contains(ev.target)) return;
      closeMenu(false);
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      if (!modal.hidden) {
        ev.preventDefault();
        closeModal();
      } else if (!menu.hidden) {
        ev.preventDefault();
        closeMenu(true);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHelp);
  else initHelp();
})(typeof globalThis !== 'undefined' ? globalThis : this);
