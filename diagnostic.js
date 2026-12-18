/* Diagnostic environnemental : occupation du sol de Ngandajika (ESA WorldCover 2021). */
(() => {
  'use strict';
  const root = document.getElementById('occupationSol');
  if (!root) return;
  const COLOR = '#2f6f4f';
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (parent) parent.append(n);
    return n;
  };
  const pct = (v) => (v < 0.1 ? '< 0,1' : v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })) + ' %';
  const km2 = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: v < 10 ? 1 : 0 }) + ' km²';
  const plot = root.querySelector('[data-role="plot"]');
  const tip = root.querySelector('[data-role="tip"]');
  const status = root.querySelector('[data-role="status"]');

  // Barres horizontales triées, une seule série ; la part de chaque classe est écrite au bout de la barre.
  function draw(rows) {
    plot.textContent = '';
    const W = Math.max(plot.clientWidth || 720, 300);
    const narrow = W < 520;
    const labelW = narrow ? 0 : 230, rowH = narrow ? 44 : 30, valueW = 64;
    const H = rows.length * rowH + 8;
    const x0 = labelW, x1 = W - valueW;
    const max = Math.max(...rows.map((r) => r.pourcentage));
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img',
      'aria-label': 'Part de chaque classe d’occupation du sol dans le territoire de Ngandajika, ESA WorldCover 2021' }, plot);
    rows.forEach((r, i) => {
      const top = i * rowH + 4;
      const barY = narrow ? top + 18 : top + 6, barH = narrow ? 16 : 18;
      const w = Math.max(2, ((x1 - x0) * r.pourcentage) / max);
      el('text', { x: narrow ? 0 : labelW - 10, y: narrow ? top + 12 : barY + 13, 'text-anchor': narrow ? 'start' : 'end', class: 'tg-axis ds-label' }, svg).textContent = r.classe;
      const bar = el('path', { d: `M${x0},${barY}h${w - 3}q3,0 3,3v${barH - 6}q0,3 -3,3h${-(w - 3)}Z`, fill: COLOR }, svg);
      el('text', { x: x0 + w + 6, y: barY + 13, class: 'tg-label' }, svg).textContent = pct(r.pourcentage);
      const hit = el('rect', { x: 0, y: top, width: W, height: rowH, fill: 'transparent' }, svg);
      hit.addEventListener('pointerenter', () => {
        bar.setAttribute('fill', '#1f4f37');
        tip.textContent = '';
        const h = document.createElement('strong'); h.textContent = r.classe; tip.append(h);
        const d = document.createElement('div'); d.textContent = `${km2(r.surface_km2)} · ${pct(r.pourcentage)} du territoire`; tip.append(d);
        tip.hidden = false;
        const box = svg.getBoundingClientRect();
        tip.style.left = `${Math.min(((x0 + w) / W) * box.width + 12, box.width - tip.offsetWidth)}px`;
        tip.style.top = `${(top / H) * box.height}px`;
      });
      hit.addEventListener('pointerleave', () => { bar.setAttribute('fill', COLOR); tip.hidden = true; });
    });
  }

  fetch('data/occupation-sol-ngandajika.csv', { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then((text) => {
      const [head, ...lines] = text.trim().split(/\r?\n/);
      const cols = head.split(',');
      const rows = lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])))
        .map((r) => ({ classe: r.classe, surface_km2: +r.surface_km2, pourcentage: +r.pourcentage }))
        .sort((a, b) => b.pourcentage - a.pourcentage);
      draw(rows);
      let raf;
      window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => draw(rows)); });
      const tbody = root.querySelector('tbody');
      for (const r of rows) {
        const tr = document.createElement('tr');
        for (const v of [r.classe, km2(r.surface_km2), pct(r.pourcentage)]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
        tbody.append(tr);
      }
      const total = rows.reduce((a, r) => a + r.surface_km2, 0);
      status.textContent = `${rows.length} classes présentes sur ${km2(total)}. Année de la carte : 2021.`;
    })
    .catch(() => { status.textContent = 'Les données d’occupation du sol n’ont pas pu être chargées.'; });
})();
