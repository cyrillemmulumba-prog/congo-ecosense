/* Précipitations CHIRPS v3 moyennées sur le territoire de Ngandajika : régime mensuel et cumuls annuels. */
(() => {
  'use strict';
  const root = document.getElementById('pluieNgandajika');
  if (!root) return;
  const COLOR = '#2e8fb7';
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (parent) parent.append(n);
    return n;
  };
  const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  const status = root.querySelector('[data-role="status"]');

  function parse(text) {
    const [head, ...lines] = text.trim().split(/\r?\n/);
    const cols = head.split(',');
    const iy = cols.indexOf('year'), im = cols.indexOf('month'), iv = cols.indexOf('mean_precip_mm');
    return lines.map((l) => l.split(',')).map((c) => ({ annee: +c[iy], mois: +c[im], mm: +c[iv] }))
      .filter((r) => Number.isFinite(r.mm));
  }

  // Diagramme en barres, une seule série ; infobulle au survol ; ligne de référence facultative.
  function bars(target, tip, items, { refValue, refLabel, labelEvery = 1, aria }) {
    target.textContent = '';
    const W = Math.max(target.clientWidth || 640, 300), H = 240;
    const m = { l: 44, r: 12, t: 14, b: 28 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const max = Math.max(...items.map((d) => d.v), refValue || 0);
    const step = max > 1000 ? 500 : max > 200 ? 50 : 20;
    const top = Math.ceil(max / step) * step;
    const y = (v) => m.t + ph - (v / top) * ph;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': aria }, target);
    for (let v = 0; v <= top; v += step) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: 'tg-grid' }, svg);
      el('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'tg-axis' }, svg).textContent = nf.format(v);
    }
    const slot = pw / items.length, bw = Math.max(2, Math.min(36, slot - 2));
    const rects = items.map((d, i) => {
      const x = m.l + i * slot + (slot - bw) / 2, h = Math.max(1, (d.v / top) * ph);
      const r = el('path', { d: `M${x},${y(0)}V${y(0) - h + 3}q0,-3 3,-3h${bw - 6}q3,0 3,3V${y(0)}Z`, fill: COLOR }, svg);
      if (i % labelEvery === 0) el('text', { x: x + bw / 2, y: H - 9, 'text-anchor': 'middle', class: 'tg-axis' }, svg).textContent = slot < 34 && d.short ? d.short : d.label;
      return { r, x, d };
    });
    el('line', { x1: m.l, x2: W - m.r, y1: y(0), y2: y(0), class: 'tg-base' }, svg);
    if (refValue) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(refValue), y2: y(refValue), stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }, svg);
      el('text', { x: W - m.r, y: y(refValue) - 6, 'text-anchor': 'end', class: 'tg-label' }, svg).textContent = refLabel;
    }
    const hit = el('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent' }, svg);
    const hide = () => { tip.hidden = true; rects.forEach((o) => o.r.setAttribute('fill', COLOR)); };
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('pointermove', (ev) => {
      const box = svg.getBoundingClientRect();
      const i = Math.floor(((ev.clientX - box.left) * (W / box.width) - m.l) / slot);
      const o = rects[i];
      if (!o) return hide();
      rects.forEach((p) => p.r.setAttribute('fill', p === o ? '#1f6f93' : COLOR));
      tip.textContent = '';
      const h = document.createElement('strong'); h.textContent = o.d.title; tip.append(h);
      const line = document.createElement('div'); line.textContent = o.d.detail; tip.append(line);
      tip.hidden = false;
      const px = ((o.x + bw / 2) / W) * box.width;
      tip.style.left = `${Math.min(Math.max(px - tip.offsetWidth / 2, 0), box.width - tip.offsetWidth)}px`;
    });
  }

  function fill(tbody, rows) {
    for (const cells of rows) {
      const tr = document.createElement('tr');
      for (const c of cells) { const td = document.createElement('td'); td.textContent = c; tr.append(td); }
      tbody.append(tr);
    }
  }

  fetch('data/chirps-ngandajika-mensuel.csv', { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then((text) => {
      const rows = parse(text);
      const first = rows[0], last = rows[rows.length - 1];
      // Régime mensuel : moyenne, pour chaque mois de l'année, de tous les mois disponibles.
      const clim = MOIS.map((label, k) => {
        const v = rows.filter((r) => r.mois === k + 1).map((r) => r.mm);
        const mean = v.reduce((a, b) => a + b, 0) / v.length;
        return { label: label.replace('.', ''), short: label[0].toUpperCase(), v: mean, n: v.length, title: label, detail: `${nf.format(mean)} mm en moyenne (${v.length} années)` };
      });
      // Cumuls annuels : années complètes uniquement.
      const byYear = new Map();
      for (const r of rows) byYear.set(r.annee, (byYear.get(r.annee) || []).concat(r.mm));
      const annual = [...byYear].filter(([, v]) => v.length === 12)
        .map(([a, v]) => ({ annee: a, v: v.reduce((x, y) => x + y, 0) }));
      const mean = annual.reduce((a, d) => a + d.v, 0) / annual.length;
      const y0 = annual[0].annee, y1 = annual[annual.length - 1].annee;

      const draw = () => {
        bars(root.querySelector('[data-role="clim"]'), root.querySelector('[data-role="tip-clim"]'), clim,
          { aria: `Précipitations moyennes par mois de l’année à Ngandajika, ${first.annee}–${last.annee}, en millimètres` });
        bars(root.querySelector('[data-role="annual"]'), root.querySelector('[data-role="tip-annual"]'),
          annual.map((d) => ({ label: String(d.annee), v: d.v, title: String(d.annee), detail: `${nf.format(d.v)} mm sur l’année` })),
          { refValue: mean, refLabel: `moyenne ${nf.format(mean)} mm`, labelEvery: 5,
            aria: `Cumul annuel des précipitations à Ngandajika, ${y0}–${y1}, en millimètres` });
      };
      draw();
      let raf;
      window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); });

      fill(root.querySelector('[data-role="table-clim"] tbody'), clim.map((d, k) => [MOIS[k], nf.format(d.v), d.n]));
      fill(root.querySelector('[data-role="table-annual"] tbody'), annual.map((d) => [d.annee, nf.format(d.v)]));
      const wettest = annual.reduce((a, b) => (b.v > a.v ? b : a)), driest = annual.reduce((a, b) => (b.v < a.v ? b : a));
      status.textContent = `${rows.length} mois, de ${MOIS[first.mois - 1]} ${first.annee} à ${MOIS[last.mois - 1]} ${last.annee}. `
        + `Cumul annuel moyen ${y0}–${y1} : ${nf.format(mean)} mm ; année la plus sèche ${driest.annee} (${nf.format(driest.v)} mm), `
        + `la plus pluvieuse ${wettest.annee} (${nf.format(wettest.v)} mm).`;
    })
    .catch(() => { status.textContent = 'Les données de précipitations n’ont pas pu être chargées.'; });
})();
