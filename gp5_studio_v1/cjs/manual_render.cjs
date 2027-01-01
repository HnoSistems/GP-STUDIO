/* Renderiza la fuente JSON del manual a HTML para la ventana de Ayuda. */
'use strict';

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inline(value) {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function renderTable(block) {
  const headers = Array.isArray(block.headers) ? block.headers : [];
  const rows = Array.isArray(block.rows) ? block.rows : [];
  const widths = Array.isArray(block.widths) && block.widths.length === headers.length
    ? block.widths
    : null;
  const total = widths ? widths.reduce((sum, value) => sum + Number(value || 0), 0) : 0;
  const colgroup = widths && total > 0
    ? '<colgroup>' + widths.map((value) => `<col style="width:${(Number(value) / total * 100).toFixed(2)}%">`).join('') + '</colgroup>'
    : '';
  const head = headers.length
    ? '<thead><tr>' + headers.map((cell) => `<th>${inline(cell)}</th>`).join('') + '</tr></thead>'
    : '';
  const body = '<tbody>' + rows.map((row) => '<tr>' + row.map((cell) => `<td>${inline(cell)}</td>`).join('') + '</tr>').join('') + '</tbody>';
  return `<div class="help-table-wrap"><table class="help-table">${colgroup}${head}${body}</table></div>`;
}

function renderBlock(block) {
  if (!block || typeof block !== 'object') return '';
  if (block.type === 'p') return `<p>${inline(block.text || '')}</p>`;
  if (block.type === 'h3') return `<h3>${inline(block.text || '')}</h3>`;
  if (block.type === 'ul' || block.type === 'ol') {
    const tag = block.type;
    return `<${tag}>` + (Array.isArray(block.items) ? block.items : []).map((item) => `<li>${inline(item)}</li>`).join('') + `</${tag}>`;
  }
  if (block.type === 'table') return renderTable(block);
  if (block.type === 'note') {
    const kind = /^[a-z-]+$/i.test(block.kind || '') ? block.kind : 'info';
    const title = block.title ? `<strong>${inline(block.title)}</strong>` : '';
    return `<aside class="help-note help-note-${kind}">${title}<p>${inline(block.text || '')}</p></aside>`;
  }
  return '';
}

function renderManualHtml(manual) {
  if (!manual || typeof manual !== 'object') return '';
  const sections = Array.isArray(manual.sections) ? manual.sections : [];
  const toc = '<nav class="help-toc" aria-label="Contenido"><strong>Contenido</strong><ol>' +
    sections.map((section) => {
      const id = escapeHtml(section.id || '');
      return `<li><a href="#help-${id}">${inline(section.title || '')}</a></li>`;
    }).join('') + '</ol></nav>';
  const intro = `<div class="help-intro">` +
    `<div class="help-intro-top"><span class="help-version">${inline(manual.version || '')}</span>` +
    `<span class="help-tagline">${inline(manual.tagline || '')}</span></div>` +
    `<p class="help-notice">${inline(manual.notice || '')}</p>` +
    `</div>`;
  const body = sections.map((section) => {
    const id = escapeHtml(section.id || '');
    return `<section class="help-section" id="help-${id}">` +
      `<h2>${inline(section.title || '')}</h2>` +
      (Array.isArray(section.blocks) ? section.blocks.map(renderBlock).join('') : '') +
      `</section>`;
  }).join('');
  const end = `<div class="help-end"><strong>${inline(manual.brand || '')}</strong><span>${inline(manual.copyright || '')}</span></div>`;
  return `<div class="help-content">${intro}${toc}${body}${end}</div>`;
}

module.exports = { renderManualHtml, inline, escapeHtml };
