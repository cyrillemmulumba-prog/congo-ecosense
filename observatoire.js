(() => {
  'use strict';
  const parseCSV = (text) => {
    const first = text.split(/\r?\n/, 1)[0] || '';
    const delimiters = [',', ';', '\t'];
    const delimiter = delimiters.sort((a,b) => first.split(b).length - first.split(a).length)[0];
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i=0; i<text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i+1] === '"') { cell += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && ch === delimiter) { row.push(cell.trim()); cell=''; }
      else if (!quoted && (ch === '\n' || ch === '\r')) {
        if (ch === '\r' && text[i+1] === '\n') i++;
        row.push(cell.trim());
        if (row.some(v => v !== '')) rows.push(row);
        row=[]; cell='';
      } else cell += ch;
    }
    row.push(cell.trim());
    if (row.some(v => v !== '')) rows.push(row);
    if (rows.length < 2) throw new Error('Le fichier ne contient pas de lignes de données.');
    const headers = rows[0].map(x => x.trim().toLowerCase());
    return {headers, rows:rows.slice(1)};
  };
  const byName = (headers, candidates) => headers.findIndex(h => candidates.includes(h));
  const svgEl = (tag, attrs={}) => {
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));
    return el;
  };
  function drawRain(points, target) {
    target.textContent='';
    if (!points.length) return;
    const width=Math.max(target.clientWidth||520,320), height=220, left=48, right=12, top=12, bottom=35;
    const values=points.map(p=>p.value), max=Math.max(...values,1), min=0;
    const plotH=height-top-bottom, plotW=width-left-right;
    const s=svgEl('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':'Précipitations mensuelles en millimètres'});
    [0,.5,1].forEach(f=>{
      const y=top+plotH*(1-f);
      s.append(svgEl('line',{x1:left,x2:width-right,y1:y,y2:y,stroke:'#dce3dc','stroke-width':1}));
      const t=svgEl('text',{x:left-7,y:y+4,'text-anchor':'end',fill:'#66746c','font-size':10});
      t.textContent=Math.round(max*f); s.append(t);
    });
    const coords=points.map((p,i)=>({x:left+(points.length===1?plotW/2:i*plotW/(points.length-1)),y:top+plotH-(p.value/max)*plotH,p}));
    const path=svgEl('path',{d:coords.map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' '),fill:'none',stroke:'#287b5a','stroke-width':2.5,'stroke-linejoin':'round','stroke-linecap':'round'});
    s.append(path);
    coords.forEach(({x,y,p})=>{
      const circle=svgEl('circle',{cx:x,cy:y,r:3.5,fill:'#d3e66e',stroke:'#153f32','stroke-width':1.2});
      const title=svgEl('title'); title.textContent=`${p.label} : ${p.value.toFixed(1)} mm`; circle.append(title); s.append(circle);
    });
    const start=coords[0], end=coords[coords.length-1];
    for (const item of [{x:start.x,label:start.p.label},{x:end.x,label:end.p.label}]) {
      const t=svgEl('text',{x:item.x,y:height-8,'text-anchor':'middle',fill:'#66746c','font-size':10}); t.textContent=item.label; s.append(t);
    }
    target.append(s);
  }
  const chirpsInput=document.getElementById('chirpsCsv');
  if (chirpsInput) chirpsInput.addEventListener('change', async e=>{
    const file=e.target.files?.[0]; if(!file) return;
    const status=document.getElementById('chirpsStatus'), target=document.getElementById('chirpsChart');
    try {
      const {headers,rows}=parseCSV(await file.text());
      const yi=byName(headers,['year','annee','année']);
      const mi=byName(headers,['month','mois']);
      const vi=byName(headers,['mean_precip_mm','mean_mm','precip_mm','precipitation_mm','rain_mm']);
      if(yi<0||mi<0||vi<0) throw new Error('Colonnes requises : year, month et mean_precip_mm.');
      const points=rows.map(r=>({year:Number(r[yi]),month:Number(r[mi]),value:Number(String(r[vi]).replace(',','.'))}))
        .filter(p=>p.year>1900&&p.month>=1&&p.month<=12&&Number.isFinite(p.value))
        .sort((a,b)=>a.year-b.year||a.month-b.month)
        .map(p=>({...p,label:`${p.year}-${String(p.month).padStart(2,'0')}`}));
      if(!points.length) throw new Error('Aucune ligne exploitable.');
      drawRain(points,target);
      status.textContent=`Aperçu local : ${points.length} mois, ${points[0].label} à ${points.at(-1).label}. Aucun téléversement effectué.`;
    } catch(err) { target.textContent=''; status.textContent=`Import non interprété : ${err.message}`; }
    e.target.value='';
  });
  const ineraInput=document.getElementById('ineraCsv');
  if(ineraInput) ineraInput.addEventListener('change', async e=>{
    const file=e.target.files?.[0]; if(!file) return;
    const status=document.getElementById('ineraStatus'), summary=document.getElementById('ineraSummary');
    try {
      const {headers,rows}=parseCSV(await file.text());
      const dateI=byName(headers,['date','observation_date','datetime']);
      const variableI=byName(headers,['variable','element','parametre','paramètre']);
      const valueI=byName(headers,['value','valeur','observation']);
      const qualityI=byName(headers,['quality_flag','qc_flag','quality','qa_qc','status']);
      const stationI=byName(headers,['station','station_name','nom_station']);
      if(dateI<0||variableI<0||valueI<0) throw new Error('Colonnes requises : date, variable et value.');
      let stationRows=rows;
      let stationNote='';
      if(stationI>=0) {
        stationRows=rows.filter(r=>(r[stationI]||'').toLowerCase().includes('gandajika'));
        stationNote=` ${stationRows.length} lignes correspondent à Gandajika.`;
      } else {
        stationNote=' La colonne station est absente : le filtre Gandajika ne peut pas être appliqué.';
      }
      const usable=stationRows.filter(r=>r[dateI]&&r[variableI]&&Number.isFinite(Number(String(r[valueI]).replace(',','.'))));
      const vars=[...new Set(usable.map(r=>r[variableI]))];
      const dates=usable.map(r=>r[dateI]).sort();
      const station=stationI>=0?'Gandajika (filtre texte)':'non précisée';
      const qualityValues=qualityI>=0?[...new Set(usable.map(r=>r[qualityI]).filter(Boolean))].slice(0,8):[];
      status.textContent=`Aperçu local : ${usable.length} lignes numériques sur ${stationRows.length} lignes retenues.${stationNote} Aucun téléversement effectué.`;
      summary.textContent=`Station : ${station}. Variables : ${vars.join(', ')}. Période du fichier : ${dates[0]||'non précisée'} à ${dates.at(-1)||'non précisée'}.${qualityI>=0?' Indicateurs de qualité présents : '+(qualityValues.join(', ')||'valeurs non renseignées')+'.':' Aucun champ qualité détecté.'}`;
    } catch(err) { summary.textContent=''; status.textContent=`Import non interprété : ${err.message}`; }
    e.target.value='';
  });
})();
