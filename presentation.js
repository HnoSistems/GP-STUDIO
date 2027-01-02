(() => {
  const board = document.querySelector('.presentation-board');
  const tabs = Array.from(document.querySelectorAll('.phase-button[data-phase]'));
  const panels = Array.from(document.querySelectorAll('.phase-panel[data-phase-panel]'));
  const order = tabs.map((tab) => tab.dataset.phase);

  if (!tabs.length) return;

  const AUTO_MS = 8000;
  const RESUME_MS = 2400;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cycleEnabled = !reduced;

  let current = 'prototype';
  let autoTimer = 0;
  let resumeTimer = 0;
  let pointerInside = false;
  let keyboardFocusInside = false;

  function directionFor(phase) {
    const from = order.indexOf(current);
    const to = order.indexOf(phase);
    return to < from ? 'prev' : 'next';
  }

  function activate(phase, options = {}) {
    if (!order.includes(phase)) return;

    const changed = phase !== current;
    const direction = options.direction || directionFor(phase);

    document.body.dataset.theme = phase;
    if (board) {
      board.dataset.theme = phase;
      board.dataset.direction = direction;
    }

    tabs.forEach((tab) => {
      const active = tab.dataset.phase === phase;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && options.focus) tab.focus();
    });

    panels.forEach((panel) => {
      const active = panel.dataset.phasePanel === phase;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
      if (active && changed) {
        panel.style.animation = 'none';
        void panel.offsetWidth;
        panel.style.animation = '';
      }
    });

    current = phase;

    if (options.restartAuto) scheduleAuto(AUTO_MS);
  }

  function clearAuto() {
    if (autoTimer) {
      window.clearTimeout(autoTimer);
      autoTimer = 0;
    }
  }

  function pauseAuto() {
    clearAuto();
    if (resumeTimer) {
      window.clearTimeout(resumeTimer);
      resumeTimer = 0;
    }
  }

  function scheduleAuto(delay = AUTO_MS) {
    clearAuto();
    if (!cycleEnabled || pointerInside || keyboardFocusInside || document.hidden) return;

    autoTimer = window.setTimeout(() => {
      const index = order.indexOf(current);
      const next = order[(index + 1) % order.length];
      activate(next, { direction: 'next' });
      scheduleAuto(AUTO_MS);
    }, delay);
  }

  function resumeAutoSoon(delay = RESUME_MS) {
    if (!cycleEnabled) return;
    if (resumeTimer) window.clearTimeout(resumeTimer);
    resumeTimer = window.setTimeout(() => {
      resumeTimer = 0;
      if (!pointerInside && !keyboardFocusInside) scheduleAuto(AUTO_MS);
    }, delay);
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      activate(tab.dataset.phase, { direction: directionFor(tab.dataset.phase) });
      if (!pointerInside && !keyboardFocusInside) scheduleAuto(AUTO_MS);
    });

    tab.addEventListener('pointerenter', () => {
      activate(tab.dataset.phase, { direction: directionFor(tab.dataset.phase) });
    });

    tab.addEventListener('focus', () => {
      activate(tab.dataset.phase, { direction: directionFor(tab.dataset.phase) });
    });

    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const next = tabs[(index + delta + tabs.length) % tabs.length];
      activate(next.dataset.phase, {
        focus: true,
        direction: delta > 0 ? 'next' : 'prev'
      });
    });
  });

  if (board) {
    board.addEventListener('pointerenter', () => {
      pointerInside = true;
      pauseAuto();
    });

    board.addEventListener('pointerleave', () => {
      pointerInside = false;
      resumeAutoSoon();
    });

    board.addEventListener('pointerdown', () => {
      pauseAuto();
      resumeAutoSoon(10000);
    });

    board.addEventListener('focusin', (event) => {
      // Solo la navegación por teclado mantiene pausado el pase automático.
      const target = event.target;
      if (target && target.matches && target.matches('.phase-button:focus-visible')) {
        keyboardFocusInside = true;
        pauseAuto();
      }
    });

    board.addEventListener('focusout', (event) => {
      if (event.relatedTarget && board.contains(event.relatedTarget)) return;
      keyboardFocusInside = false;
      resumeAutoSoon();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pauseAuto();
      return;
    }
    if (!pointerInside && !keyboardFocusInside) scheduleAuto(AUTO_MS);
  });

  activate('prototype');
  scheduleAuto(AUTO_MS);
})();
