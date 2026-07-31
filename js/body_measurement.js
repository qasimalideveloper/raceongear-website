/* ==========================================================================
   RACEON, body_measurement.js
   Handles measurement form interactivity, progress tracking, and PDF export
   ========================================================================== */

(function () {
  'use strict';

  /* ── Constants ── */
  const TOTAL_FIELDS = 30;

  /* ── Elements ── */
  const progressFill  = document.getElementById('bm-progress-fill');
  const progressCount = document.getElementById('bm-progress-count');
  const allInputs     = () => document.querySelectorAll('.bm-meas-input');

  /* ── Progress Tracker ── */
  function updateProgress () {
    const inputs  = allInputs();
    let filled    = 0;
    inputs.forEach(inp => { if (inp.value.trim() !== '') filled++; });
    const pct = Math.round((filled / TOTAL_FIELDS) * 100);
    if (progressFill)  progressFill.style.width = pct + '%';
    if (progressCount) progressCount.textContent = filled + ' / ' + TOTAL_FIELDS + ' completed (' + pct + '%)';
  }

  /* ── Attach progress listeners ── */
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.bm-meas-input').forEach(inp => {
      inp.addEventListener('input', updateProgress);
    });
    updateProgress();
  });

  /* ── Toast helper ── */
  function showToast (msg, isError) {
    const existing = document.querySelector('.bm-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'bm-toast' + (isError ? ' error' : '');
    toast.textContent = msg;
    document.body.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('show'));

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 350);
    }, 4000);
  }

  /* ── Validation helper ── */
  function validateForm () {
    const name   = document.getElementById('bm-name')?.value.trim();
    const weight = document.getElementById('bm-weight')?.value.trim();

    if (!name) {
      showToast('Please enter a name before downloading.', true);
      document.getElementById('bm-name')?.focus();
      return false;
    }
    if (!weight || isNaN(weight) || Number(weight) <= 0) {
      showToast('Please enter a valid weight in kg.', true);
      document.getElementById('bm-weight')?.focus();
      return false;
    }

    // Warn if measurements are empty but don't block
    const filled = [...allInputs()].filter(i => i.value.trim() !== '').length;
    if (filled === 0) {
      showToast('Warning: No measurements entered. Please fill in at least some measurements.', true);
      return false;
    }
    return true;
  }

  /* ── Collect all form data for PDF ── */
  function collectData () {
    const data = {
      name:       document.getElementById('bm-name')?.value.trim()       || '',
      weight:     document.getElementById('bm-weight')?.value.trim()     || '',
      gender:     document.getElementById('bm-gender')?.value            || '',
      suitType:   document.getElementById('bm-suit-type')?.value         || '',
      zipper:     document.getElementById('bm-zipper')?.value            || '',
      perforated: document.getElementById('bm-perforated')?.value        || '',
      lining:     document.getElementById('bm-lining')?.value            || '',
      hump:       document.getElementById('bm-hump')?.value              || '',
      boots:      document.getElementById('bm-boots')?.value             || '',
      measurements: []
    };

    document.querySelectorAll('.bm-meas-card').forEach(card => {
      const num     = card.dataset.num     || '';
      const name    = card.dataset.name    || '';
      const val     = card.querySelector('.bm-meas-input')?.value.trim() || '';
      const abVal   = card.querySelector('.bm-ab-input')?.value.trim()   || '';
      data.measurements.push({ num, name, val, abVal });
    });

    return data;
  }

  /* ── Generate & Print PDF ── */
  window.downloadMeasurementPDF = function () {
    if (!validateForm()) return;

    const data = collectData();

    // Build a print-ready HTML document
    const rows = data.measurements.map(m => `
      <tr>
        <td style="width:32px; text-align:center;">
          <span style="display:inline-flex;align-items:center;justify-content:center;
            width:22px;height:22px;border-radius:50%;background:#C0272D;color:#fff;
            font-size:0.65rem;font-weight:800;">${m.num}</span>
        </td>
        <td style="font-weight:600;text-transform:uppercase;font-size:0.8rem;letter-spacing:0.03em;">${m.name}</td>
        <td style="text-align:right;font-size:0.88rem;font-weight:700;color:#333;">
          ${m.val ? m.val + ' cm' : ''}
        </td>
        ${m.abVal ? `<td style="font-size:0.75rem;color:#C0272D;">${m.abVal} cm (w/ vest)</td>` : '<td></td>'}
      </tr>
    `).join('');

    const infoRows = [
      ['Name', data.name], ['Weight', data.weight + ' kg'],
      ['Gender', data.gender], ['Suit Type', data.suitType],
      ['Zipper', data.zipper], ['Perforated', data.perforated],
      ['Inside Lining', data.lining], ['Hump', data.hump], ['Boots', data.boots]
    ].map(([k, v]) => `
      <div style="display:flex;gap:0.5rem;font-size:0.82rem;margin-bottom:0.35rem;">
        <span style="color:#777;min-width:110px;">${k}:</span>
        <span style="font-weight:600;">${v || ''}</span>
      </div>
    `).join('');

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>RACEON, Body Measurements, ${data.name}</title>
  <style>
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family: Arial, sans-serif; color: #1a1a1a; padding: 2.5cm 2cm; font-size: 12px; }
    h1 { font-size: 1.3rem; text-transform:uppercase; letter-spacing:0.08em; text-align:center; }
    .subtitle { text-align:center; color:#777; font-size:0.78rem; margin-top:0.3rem; }
    hr { border:none; border-top:2px solid #C0272D; margin:1rem 0; }
    .section-title { font-size:0.8rem; font-weight:700; color:#C0272D; border:1px solid #ddd;
      display:inline-block; padding:0.15rem 0.5rem; border-radius:3px; margin-bottom:0.75rem; }
    .info-block { margin-bottom:1.5rem; }
    table { width:100%; border-collapse:collapse; }
    td { padding: 0.45rem 0.5rem; border-bottom:1px solid #f0f0f0; vertical-align:middle; }
    tr:nth-child(even) td { background:#fafafa; }
    .footer { text-align:center; margin-top:2rem; font-size:0.72rem; color:#aaa; }
  </style>
</head>
<body>
  <h1>RACEON, Body Measurements</h1>
  <div class="subtitle">Generated on ${new Date().toLocaleDateString('en-GB', {day:'2-digit', month:'long', year:'numeric'})}</div>
  <hr>
  <div class="info-block">
    <div class="section-title">Basic Info</div><br>
    ${infoRows}
  </div>
  <div class="section-title">Measurements</div>
  <table style="margin-top:0.75rem;">${rows}</table>
  <div class="footer">RACEON, Premier B2B Custom MotoGP Racing Suit Manufacturer</div>
</body>
</html>`;

    const win = window.open('', '_blank');
    if (!win) {
      showToast('Pop-up blocked. Please allow pop-ups and try again.', true);
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); }, 500);
  };

  /* ── Input validation: numbers only for measurements ── */
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.bm-meas-input .bm-ab-input').forEach(inp => {
      inp.addEventListener('keypress', function (e) {
        if (!/[\d.]/.test(e.key) && e.key !== 'Backspace') e.preventDefault();
      });
    });
  });

})();
