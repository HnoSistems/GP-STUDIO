(() => {
  const tabs = Array.from(document.querySelectorAll('.phase-button[data-phase]'));
  const panels = Array.from(document.querySelectorAll('.phase-panel[data-phase-panel]'));

  function activate(phase, moveFocus) {
    tabs.forEach((tab) => {
      const active = tab.dataset.phase === phase;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && moveFocus) tab.focus();
    });
    panels.forEach((panel) => {
      const active = panel.dataset.phasePanel === phase;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
  }

  if (!tabs.length) return;

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab.dataset.phase));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const next = tabs[(index + delta + tabs.length) % tabs.length];
      activate(next.dataset.phase, true);
    });
  });

  activate('prototype');
})();
