(() => {
'use strict';
const geoEl = document.getElementById('geo');
const svg = document.getElementById('map');
const info = document.getElementById('info');
if (!geoEl || !svg || !info) return;
let G;
try { G = JSON.parse(geoEl.textContent); } catch (error) {
  info.innerHTML = '<p>Les géométries de la carte ne peuvent pas être lues.</p>'; return;
}
const NS = 'http://www.w3.org/2000/svg';
const FR = {'Upper Uele':'Haut-Uele','Lower Uele':'Bas-Uele','North Kivu':'Nord-Kivu','South Kivu':'Sud-Kivu','Central Kasai':'Kasaï-Central','Kasai':'Kasaï','Kasai-Oriental':'Kasaï-Oriental'};
const fmt = n => Number(n).toLocaleString('fr-CA');
let view = 'drc', vb, home, dragging = null, moved = false;
const el = (tag, attrs = {}) => { const node = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k,v]) => node.setAttribute(k,v)); return node; };
function setViewBox() { if (vb) svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); }
function showInfo(item) {
  const kind = item.kind === 'p' ? 'Province de la RDC' : 'Territoire · province de Lomami';
  const note = item.name === 'Ngandajika'
    ? 'Zone pilote envisagée de Congo EcoSense. Le repère cartographique est indicatif ; il ne représente pas une délimitation foncière ni une parcelle de projet.'
    : item.name === 'Lomami'
      ? 'Province de la zone pilote. Passez à la vue Lomami pour explorer ses territoires.'
      : 'Superficie indicative calculée à partir de la géométrie administrative intégrée.';
  info.innerHTML = '';
  const label = document.createElement('div'); label.className = 'map-kind'; label.textContent = kind;
  const title = document.createElement('h3'); title.textContent = item.name;
  const dl = document.createElement('dl');
  [['Superficie','≈ '+fmt(item.km)+' km²'],['Niveau', item.kind === 'p' ? 'Province' : 'Territoire']].forEach(([k,v]) => {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v;
    dl.append(dt,dd);
  });
  const p = document.createElement('p'); p.textContent = note;
  info.append(label,title,dl,p);
}
function draw() {
  svg.textContent = '';
  const isLomami = view === 'lom';
  const data = isLomami ? G.lom : G.drc;
  if (!data) { info.textContent = 'La géométrie de cette vue est indisponible.'; return; }
  const b = data.b;
  home = {x:b[0], y:-b[3], w:b[2]-b[0], h:b[3]-b[1]};
  vb = {...home}; setViewBox();
  const items = (isLomami ? data.t : data.p).map(row => ({name:FR[row[0]] || row[0], d:row[1], c:row[2], km:row[3], kind:isLomami?'t':'p'}));
  const group = el('g'); svg.append(group);
  items.forEach(item => {
    const path = el('path', {d:item.d, tabindex:'0', role:'button', 'aria-label':item.name});
    if ((isLomami && item.name === 'Ngandajika') || (!isLomami && item.name === 'Lomami')) path.classList.add('hl');
    const activate = () => {
      if (moved) return;
      if (!isLomami && item.name === 'Lomami') { setView('lom'); return; }
      group.querySelectorAll('.sel').forEach(node => node.classList.remove('sel'));
      path.classList.add('sel'); group.append(path); showInfo(item);
    };
    path.addEventListener('click', activate);
    path.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activate(); } });
    group.append(path);
  });
  const scale = (home.w / Math.max(svg.clientWidth, 400));
  items.forEach(item => {
    if (isLomami || item.name === 'Lomami' || item.name === 'Kinshasa') {
      const text = el('text', {x:item.c[0],y:item.c[1],'text-anchor':'middle','font-size':13*scale,'stroke-width':3*scale});
      text.textContent = item.name; svg.append(text);
    }
  });
  const point = isLomami ? [23962,6809] : [2396,681];
  svg.append(el('circle', {cx:point[0], cy:point[1], r:(isLomami?7:5)*scale}));
  const initial = items.find(item => item.name === (isLomami ? 'Ngandajika' : 'Lomami'));
  if (initial) showInfo(initial);
}
function setView(next) {
  view = next;
  document.getElementById('vDrc').classList.toggle('active', next === 'drc');
  document.getElementById('vLom').classList.toggle('active', next === 'lom');
  draw();
}
function zoom(factor) {
  if (!vb || !home) return;
  const nextW = vb.w * factor, ratio = nextW / home.w;
  if (ratio < .08 || ratio > 1.5) return;
  const cx = vb.x + vb.w/2, cy = vb.y + vb.h/2;
  vb.w = nextW; vb.h *= factor; vb.x = cx-vb.w/2; vb.y = cy-vb.h/2; setViewBox();
}
document.getElementById('vDrc').addEventListener('click', () => setView('drc'));
document.getElementById('vLom').addEventListener('click', () => setView('lom'));
document.getElementById('zIn').addEventListener('click', () => zoom(.78));
document.getElementById('zOut').addEventListener('click', () => zoom(1/.78));
document.getElementById('zReset').addEventListener('click', () => { vb = {...home}; setViewBox(); });
svg.addEventListener('pointerdown', event => { if (!vb) return; dragging = {x:event.clientX,y:event.clientY,vx:vb.x,vy:vb.y}; moved = false; });
svg.addEventListener('pointermove', event => {
  if (!dragging || !vb) return;
  const dx = event.clientX-dragging.x, dy = event.clientY-dragging.y;
  if (Math.abs(dx)+Math.abs(dy) > 5) { moved = true; try { svg.setPointerCapture(event.pointerId); } catch (_) {} }
  if (!moved) return;
  const factor = vb.w / Math.max(svg.clientWidth,1);
  vb.x = dragging.vx-dx*factor; vb.y = dragging.vy-dy*factor; setViewBox();
});
const endDrag = () => { dragging = null; window.setTimeout(() => { moved = false; }, 0); };
svg.addEventListener('pointerup', endDrag); svg.addEventListener('pointercancel', endDrag);
svg.addEventListener('wheel', event => { event.preventDefault(); zoom(event.deltaY < 0 ? .88 : 1/.88); }, {passive:false});

// CSV parser: supports comma, semicolon or tab separators and quoted fields.
function parseCSV(text) {
  const firstLine = text.split(/\r?\n/,1)[0] || '';
  const candidates = [',',';','\t'];
  const delimiter = candidates.sort((a,b) => firstLine.split(b).length-firstLine.split(a).length)[0];
  const rows=[]; let row=[], cell='', quoted=false;
  for (let i=0; i<text.length; i++) {
    const ch=text[i];
    if (ch === '"') { if (quoted && text[i+1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && ch === delimiter) { row.push(cell.trim()); cell=''; }
    else if (!quoted && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && text[i+1] === '\n') i++;
      row.push(cell.trim()); if (row.some(v=>v!=='')) rows.push(row); row=[]; cell='';
    } else cell += ch;
  }
  row.push(cell.trim()); if (row.some(v=>v!=='')) rows.push(row);
  if (rows.length < 2) throw new Error('Le fichier ne contient pas assez de lignes.');
  const headers = rows[0].map(v=>v.toLowerCase().replace(/\s+/g,'_'));
  const thresholdIndex = headers.findIndex(v=>/threshold|seuil/.test(v));
  const totals = new Map();
  const wide = headers.map((header,index)=> { const m=header.match(/loss.*?(19|20)(\d\d)$/); return m ? [index,Number(m[1]+m[2])] : null; }).filter(Boolean);
  const keep = r => thresholdIndex < 0 || !r[thresholdIndex] || Number(String(r[thresholdIndex]).replace(',','.')) === 30;
  if (wide.length >= 3) {
    rows.slice(1).filter(keep).forEach(r=>wide.forEach(([index,year])=>{
      const value=Number(String(r[index]||'').replace(',','.'));
      if (Number.isFinite(value)) totals.set(year,(totals.get(year)||0)+value);
    }));
  } else {
    const yearIndex = headers.findIndex(v=>/year|annee|année/.test(v));
    const valueIndex = headers.findIndex((v,i)=>i!==yearIndex && /(loss|perte)/.test(v) && /(ha|area|surface)/.test(v));
    if (yearIndex < 0 || valueIndex < 0) throw new Error('Colonnes année et perte en hectares introuvables.');
    rows.slice(1).filter(keep).forEach(r=>{
      const year=Number(r[yearIndex]), value=Number(String(r[valueIndex]||'').replace(',','.'));
      if (year > 1990 && Number.isFinite(value)) totals.set(year,(totals.get(year)||0)+value);
    });
  }
  const years=[...totals.keys()].sort((a,b)=>a-b);
  if (!years.length) throw new Error('Aucune observation annuelle exploitable.');
  return {ans:years, ha:years.map(y=>totals.get(y))};
}
const status = document.getElementById('dStatus');
const chart = document.getElementById('chart');
const meta = document.getElementById('dMeta');
function renderChart(data, localOnly=false) {
  chart.textContent = '';
  if (!data || !data.ans?.length) return;
  const width = Math.max(chart.clientWidth, 320), height = 250, left=52, right=12, top=12, bottom=35;
  const max = Math.max(...data.ha, 1), step=(width-left-right)/data.ans.length;
  const root=el('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':'Graphique des hectares de perte annuelle de couvert arboré'});
  [0,.5,1].forEach(f=>{
    const y=top+(height-top-bottom)*(1-f);
    root.append(el('line',{x1:left,x2:width-right,y1:y,y2:y,stroke:'#dce3dc','stroke-width':1}));
    const label=el('text',{x:left-8,y:y+4,'text-anchor':'end'}); label.textContent=Math.round(max*f).toLocaleString('fr-CA'); root.append(label);
  });
  data.ans.forEach((year,index)=>{
    const value=Number(data.ha[index])||0, barH=(height-top-bottom)*value/max;
    const rect=el('rect',{class:'bar',x:left+index*step+Math.max(1,step*.12),y:height-bottom-barH,width:Math.max(1,step*.76),height:Math.max(0,barH),rx:2});
    const title=el('title'); title.textContent=`${year} : ${Math.round(value).toLocaleString('fr-CA')} ha`; rect.append(title); root.append(rect);
    if (data.ans.length <= 12 || index % Math.ceil(data.ans.length/8) === 0 || index === data.ans.length-1) {
      const label=el('text',{x:left+index*step+step/2,y:height-9,'text-anchor':'middle'}); label.textContent=String(year); root.append(label);
    }
  });
  chart.append(root);
  const total=data.ha.reduce((a,b)=>a+(Number(b)||0),0);
  status.textContent = localOnly ? 'Aperçu local uniquement' : 'Données chargées';
  meta.textContent = `${data.ans[0]}–${data.ans[data.ans.length-1]} · total affiché : ${Math.round(total).toLocaleString('fr-CA')} ha. ${localOnly ? 'Ces données restent dans ce navigateur et ne sont pas publiées.' : `Source : ${data.src||'Global Forest Watch'}${data.maj?' · mise à jour : '+data.maj:''}.`}`;
}
const csvInput=document.getElementById('csv');
const importMsg=document.getElementById('impMsg');
csvInput.addEventListener('change', async event => {
  const file=event.target.files?.[0]; if (!file) return;
  try { const parsed=parseCSV(await file.text()); renderChart(parsed,true); importMsg.textContent=`Fichier lu : ${file.name} (${parsed.ans.length} années). Pour publier la série, préparer et valider un donnees.json avec ses métadonnées.`; }
  catch(error) { status.textContent='Import non interprété'; importMsg.textContent=error.message; }
  event.target.value='';
});
(async()=>{
  try {
    const response=await fetch('donnees.json',{cache:'no-store'});
    if (!response.ok) return;
    const data=await response.json();
    if (Array.isArray(data.ans) && Array.isArray(data.ha) && data.ans.length === data.ha.length) renderChart(data,false);
  } catch (_) { /* En ouverture file:// ou sans données, conserver le message explicite. */ }
})();
draw();
})();
