/* Diagnostic environnemental : régime des feux de Ngandajika (MODIS MCD64A1 v061). */
(() => {
  'use strict';
  const rootAn = document.getElementById('feuxAnnuel');
  const rootMois = document.getElementById('feuxMois');
  if (!rootAn || !rootMois) return;
  const COLOR = '#c4501b', HOVER = '#8f3a12';
  const NS = 'http://www.w3.org/2000/svg';
  const ABR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (parent) parent.append(n);
    return n;
  };
  const nf = (v, d = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
  const km2 = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' km²';
  const parse = (text) => {
    const [head, ...lines] = text.trim().split(/\r?\n/);
    const cols = head.split(',');
    return lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])));
  };
  const get = (url) => fetch(url, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); });

  // Barres verticales, une seule série. bars : [{label, short, value, hollow, tip: [titre, lignes…], valueLabel}]
  function bars(root, bars, { aria, ref, refLabel, tickEvery = 1 }) {
    const plot = root.querySelector('[data-role="plot"]');
    const tip = root.querySelector('[data-role="tip"]');
    plot.textContent = '';
    const W = Math.max(plot.clientWidth || 720, 300), H = 260;
    const m = { l: 38, r: 8, t: ref ? 34 : 22, b: 26 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const max = Math.max(...bars.map((b) => b.value), ref || 0);
    const step = max > 30 ? 10 : 5;
    const top = Math.ceil(max / step) * step;
    const y = (v) => m.t + ih - (ih * v) / top;
    const slot = iw / bars.length, bw = Math.max(4, Math.min(34, slot - 2));
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': aria }, plot);
    for (let v = 0; v <= top; v += step) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: v ? 'tg-grid' : 'tg-base' }, svg);
      el('text', { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'tg-axis' }, svg).textContent = `${v} %`;
    }
    const every = slot < 34 ? tickEvery : 1;
    bars.forEach((b, i) => {
      const cx = m.l + slot * i + slot / 2, x = cx - bw / 2;
      const h = Math.max(1, y(0) - y(b.value)), r = Math.min(3, bw / 2, h);
      const d = `M${x},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}Z`;
      const bar = el('path', b.hollow
        ? { d, fill: '#fff', stroke: COLOR, 'stroke-width': 1.5, 'stroke-dasharray': '3 2' }
        : { d, fill: COLOR }, svg);
      if (i % every === 0) el('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'tg-axis' }, svg).textContent = slot < 34 && b.short ? b.short : b.label;
      if (b.valueLabel) el('text', { x: cx, y: y(b.value) - 6, 'text-anchor': 'middle', class: 'tg-label' }, svg).textContent = b.valueLabel;
      const hit = el('rect', { x: m.l + slot * i, y: m.t, width: slot, height: ih, fill: 'transparent' }, svg);
      hit.addEventListener('pointerenter', () => {
        if (b.hollow) bar.setAttribute('stroke', HOVER); else bar.setAttribute('fill', HOVER);
        tip.textContent = '';
        const s = document.createElement('strong'); s.textContent = b.tip[0]; tip.append(s);
        for (const line of b.tip.slice(1)) { const dv = document.createElement('div'); dv.textContent = line; tip.append(dv); }
        tip.hidden = false;
        const box = svg.getBoundingClientRect();
        tip.style.left = `${Math.max(0, Math.min((cx / W) * box.width + 12, box.width - tip.offsetWidth))}px`;
      });
      hit.addEventListener('pointerleave', () => { if (b.hollow) bar.setAttribute('stroke', COLOR); else bar.setAttribute('fill', COLOR); tip.hidden = true; });
    });
    if (ref) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(ref), y2: y(ref), class: 'tg-cross' }, svg);
      const t = el('text', { x: W - m.r, y: 12, 'text-anchor': 'end', class: 'tg-label' }, svg);
      t.textContent = refLabel;
      const tw = t.getComputedTextLength ? t.getComputedTextLength() : refLabel.length * 6;
      el('line', { x1: W - m.r - tw - 30, x2: W - m.r - tw - 8, y1: 8, y2: 8, class: 'tg-cross' }, svg);
    }
  }

  function fillTable(root, rows) {
    const tbody = root.querySelector('tbody');
    for (const cells of rows) {
      const tr = document.createElement('tr');
      for (const v of cells) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
      tbody.append(tr);
    }
  }

  Promise.all([get('data/feux-ngandajika-annuel.csv'), get('data/feux-ngandajika-mensuel.csv')])
    .then(([ta, tm]) => {
      const an = parse(ta).map((r) => ({ annee: +r.annee, complete: r.annee_complete === 'oui', manquants: r.mois_manquants ? r.mois_manquants.split(' ').map((m) => MOIS[+m - 1]) : [],
        km2: +r.surface_brulee_km2, pct: +r.part_territoire_pct, arbrePct: +r.part_couvert_arbore_pct })).filter((r) => r.annee >= 2001);
      const comp = an.filter((r) => r.complete);
      const moy = comp.reduce((a, r) => a + r.pct, 0) / comp.length;
      const p0 = comp[0].annee, p1 = comp[comp.length - 1].annee;
      const annualBars = an.map((r) => ({
        label: String(r.annee), short: `’${String(r.annee).slice(2)}`, value: r.pct, hollow: !r.complete,
        tip: [String(r.annee), `${km2(r.km2)} brûlés · ${nf(r.pct)} % du territoire`, `Couvert arboré touché : ${nf(r.arbrePct)} %`,
          ...(r.complete ? [] : [`Année incomplète, mois manquant${r.manquants.length > 1 ? 's' : ''} : ${r.manquants.join(', ')}`])],
      }));

      const mens = parse(tm).map((r) => ({ annee: +r.annee, mois: +r.mois, km2: +r.surface_brulee_km2 }));
      const annees = new Set(comp.map((r) => r.annee));
      const parMois = MOIS.map((_, i) => {
        const v = mens.filter((r) => r.mois === i + 1 && annees.has(r.annee)).map((r) => r.km2);
        return v.reduce((a, x) => a + x, 0) / v.length;
      });
      const tot = parMois.reduce((a, x) => a + x, 0);
      const monthBars = parMois.map((v, i) => {
        const p = (100 * v) / tot;
        return { label: ABR[i], short: MOIS[i][0].toUpperCase(), value: p, valueLabel: p >= 5 ? `${nf(p, 0)} %` : '',
          tip: [MOIS[i][0].toUpperCase() + MOIS[i].slice(1), `${km2(v)} brûlés en moyenne`, `${nf(p)} % de la surface brûlée annuelle`] };
      });

      const draw = () => {
        bars(rootAn, annualBars, { aria: `Part du territoire de Ngandajika brûlée chaque année, MODIS ${an[0].annee}–${an[an.length - 1].annee}`, ref: moy, refLabel: `moyenne ${p0}–${p1} : ${nf(moy)} %`, tickEvery: 5 });
        bars(rootMois, monthBars, { aria: `Répartition moyenne de la surface brûlée par mois, ${p0}–${p1}` });
      };
      draw();
      let raf;
      window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); });

      fillTable(rootAn, an.map((r) => [String(r.annee), km2(r.km2), `${nf(r.pct)} %`, `${nf(r.arbrePct)} %`, r.complete ? 'complète' : `manque ${r.manquants.join(', ')}`]));
      fillTable(rootMois, parMois.map((v, i) => [MOIS[i], km2(v), `${nf((100 * v) / tot)} %`]));
      const ext = (k) => comp.reduce((a, r) => (k(r, a) ? r : a));
      const lo = ext((r, a) => r.pct < a.pct), hi = ext((r, a) => r.pct > a.pct);
      rootAn.querySelector('[data-role="status"]').textContent =
        `${p0}–${p1} (années complètes) : ${nf(moy)} % du territoire brûlé en moyenne chaque année, de ${nf(lo.pct)} % (${lo.annee}) à ${nf(hi.pct)} % (${hi.annee}). Barres en pointillés : années incomplètes, sous-estimées.`;
      const saison = [4, 5, 6, 7, 8].reduce((a, i) => a + parMois[i], 0) / tot;
      rootMois.querySelector('[data-role="status"]').textContent =
        `De mai à septembre : ${nf(100 * saison, 0)} % de la surface brûlée. Moyenne des années complètes ${p0}–${p1}.`;
    })
    .catch(() => {
      for (const r of [rootAn, rootMois]) r.querySelector('[data-role="status"]').textContent = 'Les données sur les feux n’ont pas pu être chargées.';
    });
})();
