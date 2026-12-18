/* Graphique des températures mensuelles INERA de Gandajika (après contrôle de qualité Congo EcoSense). */
(() => {
  'use strict';
  const root = document.getElementById('tempGandajika');
  if (!root) return;
  const SERIES = [
    { key: 'tmax', label: 'Tmax', name: 'Maximum', color: '#d0541f', dash: '' },
    { key: 'tmoy', label: 'Tmoy', name: 'Moyenne', color: '#6a4ce2', dash: '5 4' },
    { key: 'tmin', label: 'Tmin', name: 'Minimum', color: '#2e8fb7', dash: '' },
  ];
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (parent) parent.append(n);
    return n;
  };
  const fmt = (v) => v.toFixed(1).replace('.', ',');
  const status = root.querySelector('[data-role="status"]');
  const plot = root.querySelector('[data-role="plot"]');
  const tip = root.querySelector('[data-role="tip"]');
  const tbody = root.querySelector('[data-role="table"] tbody');

  function parse(text) {
    const [head, ...lines] = text.trim().split(/\r?\n/);
    const cols = head.split(',');
    return lines.map((line) => {
      const cells = line.split(',');
      const row = Object.fromEntries(cols.map((c, i) => [c, cells[i]]));
      const out = { annee: +row.annee, mois: +row.mois };
      out.t = (out.annee - 1960) * 12 + (out.mois - 1);
      for (const s of SERIES) out[s.key] = row[s.key] === '' ? null : +row[s.key];
      return out;
    }).sort((a, b) => a.t - b.t);
  }

  function draw(rows) {
    plot.textContent = '';
    const W = Math.max(plot.clientWidth || 720, 320), H = 320;
    const m = { l: 40, r: 44, t: 12, b: 30 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const t0 = 0, t1 = (1990 - 1960) * 12 + 11;
    const vals = rows.flatMap((r) => SERIES.map((s) => r[s.key]).filter((v) => v !== null));
    const lo = Math.floor(Math.min(...vals) / 2) * 2, hi = Math.ceil(Math.max(...vals) / 2) * 2;
    const x = (t) => m.l + ((t - t0) / (t1 - t0)) * pw;
    const y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * ph;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img',
      'aria-label': 'Températures mensuelles maximales, moyennes et minimales à Gandajika, 1960–1990, en degrés Celsius' }, plot);

    for (let v = lo; v <= hi; v += 2) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: 'tg-grid' }, svg);
      el('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'tg-axis' }, svg).textContent = v;
    }
    for (let a = 1960; a <= 1990; a += 5) {
      const xt = x((a - 1960) * 12);
      el('line', { x1: xt, x2: xt, y1: H - m.b, y2: H - m.b + 4, class: 'tg-tick' }, svg);
      el('text', { x: xt, y: H - 10, 'text-anchor': 'middle', class: 'tg-axis' }, svg).textContent = a;
    }
    el('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, class: 'tg-base' }, svg);

    for (const s of SERIES) {
      const pts = rows.filter((r) => r[s.key] !== null);
      // Une rupture de série (mois manquant) coupe la ligne : aucune interpolation.
      let d = '', prev = null;
      const isolated = [];
      pts.forEach((p, i) => {
        const joined = prev && p.t - prev.t === 1;
        const next = pts[i + 1];
        if (!joined && !(next && next.t - p.t === 1)) isolated.push(p);
        d += `${joined ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p[s.key]).toFixed(1)}`;
        prev = p;
      });
      el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-dasharray': s.dash,
        'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
      for (const p of isolated) el('circle', { cx: x(p.t), cy: y(p[s.key]), r: 2.5, fill: s.color }, svg);
      const last = pts[pts.length - 1];
      el('text', { x: W - m.r + 6, y: y(last[s.key]) + 4, class: 'tg-label' }, svg).textContent = s.label;
    }

    const cross = el('line', { y1: m.t, y2: H - m.b, class: 'tg-cross', visibility: 'hidden' }, svg);
    const dots = SERIES.map((s) => el('circle', { r: 4.5, fill: s.color, stroke: '#fff', 'stroke-width': 2, visibility: 'hidden' }, svg));
    const hit = el('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent' }, svg);
    const hide = () => { cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); tip.hidden = true; };
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('pointermove', (ev) => {
      const box = svg.getBoundingClientRect();
      const tx = t0 + ((ev.clientX - box.left) * (W / box.width) - m.l) / pw * (t1 - t0);
      let best = null;
      for (const r of rows) if (!best || Math.abs(r.t - tx) < Math.abs(best.t - tx)) best = r;
      if (!best || Math.abs(best.t - tx) > 6) return hide();
      const cx = x(best.t);
      cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
      SERIES.forEach((s, i) => {
        const v = best[s.key];
        dots[i].setAttribute('visibility', v === null ? 'hidden' : 'visible');
        if (v !== null) { dots[i].setAttribute('cx', cx); dots[i].setAttribute('cy', y(v)); }
      });
      tip.textContent = '';
      const h = document.createElement('strong');
      h.textContent = `${MOIS[best.mois - 1]} ${best.annee}`;
      tip.append(h);
      for (const s of SERIES) {
        const line = document.createElement('div');
        const sw = document.createElement('span');
        sw.className = 'tg-swatch'; sw.style.background = s.color;
        line.append(sw, `${s.name} : ${best[s.key] === null ? 'non retenu' : fmt(best[s.key]) + ' °C'}`);
        tip.append(line);
      }
      tip.hidden = false;
      const px = (cx / W) * box.width;
      tip.style.left = `${Math.min(Math.max(px + 12, 0), box.width - tip.offsetWidth)}px`;
    });
  }

  fetch('data/gandajika-temperatures-mensuelles.csv', { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then((text) => {
      const rows = parse(text);
      const n = Object.fromEntries(SERIES.map((s) => [s.key, rows.filter((r) => r[s.key] !== null).length]));
      status.textContent = `${rows.length} mois avec au moins une valeur retenue · Tmax ${n.tmax} mois, Tmoy ${n.tmoy}, Tmin ${n.tmin}.`;
      for (const r of rows) {
        const tr = document.createElement('tr');
        for (const v of [r.annee, MOIS[r.mois - 1], ...SERIES.map((s) => (r[s.key] === null ? '—' : fmt(r[s.key])))]) {
          const td = document.createElement('td'); td.textContent = v; tr.append(td);
        }
        tbody.append(tr);
      }
      draw(rows);
      let raf;
      window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => draw(rows)); });
    })
    .catch(() => { status.textContent = 'Les données de température n’ont pas pu être chargées.'; });
})();
