{
const G=JSON.parse(document.getElementById('geo').textContent);
const FR={"Upper Uele":"Haut-Uele","Lower Uele":"Bas-Uele","North Kivu":"Nord-Kivu","South Kivu":"Sud-Kivu","Central Kasai":"Kasaï-Central","Kasai":"Kasaï","Kasai-Oriental":"Kasaï-Oriental"};
const NS='http://www.w3.org/2000/svg';
const svg=document.getElementById('map'),info=document.getElementById('info');
const fmt=n=>n.toLocaleString('fr-CA');
let view='drc',vb,home,sel=null,moved=false;
const el=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e};
function setVB(){svg.setAttribute('viewBox',`${vb.x} ${vb.y} ${vb.w} ${vb.h}`);}
function showInfo(it){
  const ng=it.name==='Ngandajika';
  info.innerHTML=`<strong></strong><span class="note"></span><dl><dt>Superficie</dt><dd></dd><dt>Niveau</dt><dd></dd></dl><p class="note" style="margin-top:14px"></p>`;
  info.querySelector('strong').textContent=it.name;
  info.querySelector('span').textContent=it.kind==='p'?'Province de la RDC':'Territoire, province de Lomami';
  const dd=info.querySelectorAll('dd');dd[0].textContent='≈ '+fmt(it.km)+' km²';dd[1].textContent=it.kind==='p'?'Province':'Territoire';
  info.querySelector('p').textContent=ng?'Zone pilote de Congo EcoSense. Le point rouge marque le centre de recherche de l\'INERA (6°48′ S, 23°57′ E).':it.name==='Lomami'?'Province de la zone pilote. Touchez-la pour voir ses territoires.':'Superficie calculée à partir des limites geoBoundaries.';
}
function draw(){
  svg.textContent='';
  const lom=view==='lom',D=lom?G.lom:G.drc,b=D.b;
  home={x:b[0],y:-b[3],w:b[2]-b[0],h:b[3]-b[1]};vb={...home};setVB();
  const items=(lom?D.t:D.p).map(r=>({name:FR[r[0]]||r[0],d:r[1],c:r[2],km:r[3],kind:lom?'t':'p'}));
  const g=el('g',{});svg.append(g);
  items.forEach(it=>{
    const p=el('path',{d:it.d,tabindex:0,role:'button'});
    p.setAttribute('aria-label',it.name);
    if((lom&&it.name==='Ngandajika')||(!lom&&it.name==='Lomami'))p.classList.add('hl');
    const act=()=>{if(moved)return;if(!lom&&it.name==='Lomami'){setView('lom');return}
      g.querySelectorAll('.sel').forEach(x=>x.classList.remove('sel'));p.classList.add('sel');g.append(p);showInfo(it);};
    p.addEventListener('click',act);p.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();act()}});
    g.append(p);
  });
  const s=home.w/svg.clientWidth||home.w/600;
  items.forEach(it=>{if(lom||it.name==='Lomami'||it.name==='Kinshasa'){const t=el('text',{x:it.c[0],y:it.c[1],'text-anchor':'middle','font-size':13*s,'stroke-width':3*s});t.textContent=it.name;svg.append(t)}});
  const pt=lom?[23962,6809]:[2396,681];
  svg.append(el('circle',{cx:pt[0],cy:pt[1],r:(lom?7:5)*s}));
  const it=items.find(i=>i.name===(lom?'Ngandajika':'Lomami'));showInfo(it);
}
function setView(v){view=v;document.getElementById('vDrc').classList.toggle('on',v==='drc');document.getElementById('vLom').classList.toggle('on',v==='lom');draw();}
function zoom(f){const r=vb.w*f/home.w;if((f<1&&r<0.04)||(f>1&&r>1.6))return;const cx=vb.x+vb.w/2,cy=vb.y+vb.h/2;vb.w*=f;vb.h*=f;vb.x=cx-vb.w/2;vb.y=cy-vb.h/2;setVB();}
document.getElementById('vDrc').onclick=()=>setView('drc');
document.getElementById('vLom').onclick=()=>setView('lom');
document.getElementById('zIn').onclick=()=>zoom(.7);
document.getElementById('zOut').onclick=()=>zoom(1/.7);
document.getElementById('zReset').onclick=()=>{vb={...home};setVB();};
let drag=null;
svg.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,vx:vb.x,vy:vb.y};moved=false;});
svg.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5){moved=true;svg.setPointerCapture?.(e.pointerId)}if(!moved)return;const k=vb.w/svg.clientWidth;vb.x=drag.vx-dx*k;vb.y=drag.vy-dy*k;setVB();});
const end=()=>{drag=null;setTimeout(()=>moved=false,0)};
svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);
svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?.85:1/.85)},{passive:false});
draw();

/* Données */
const st=document.getElementById('dStatus'),ch=document.getElementById('chart'),meta=document.getElementById('dMeta');
let data=null;
function chart(){
  ch.textContent='';if(!data||!ch.clientWidth)return;
  const W=ch.clientWidth,H=260,pl=48,pb=26,pt=12,n=data.ans.length,max=Math.max(...data.ha,1);
  const s=el('svg',{viewBox:`0 0 ${W} ${H}`});
  const bw=(W-pl)/n;
  [0,.5,1].forEach(f=>{const y=pt+(H-pt-pb)*(1-f);s.append(el('line',{x1:pl,x2:W,y1:y,y2:y,stroke:'currentColor','stroke-opacity':.15}));const t=el('text',{x:pl-6,y:y+4,'text-anchor':'end'});t.textContent=fmt(Math.round(max*f));s.append(t)});
  data.ans.forEach((a,i)=>{const h=(H-pt-pb)*data.ha[i]/max;const r=el('rect',{class:'bar',x:pl+i*bw+bw*.12,y:H-pb-h,width:bw*.76,height:Math.max(h,0)});const tt=el('title',{});tt.textContent=a+' : '+fmt(Math.round(data.ha[i]))+' ha';r.append(tt);s.append(r);
    if(n<=12||i%Math.ceil(n/8)===0||i===n-1){const t=el('text',{x:pl+i*bw+bw/2,y:H-6,'text-anchor':'middle'});t.textContent=a;s.append(t)}});
  ch.append(s);
}
const ro=new ResizeObserver(chart);ro.observe(ch);
function render(){
  if(!data){st.textContent='En attente des premières données';meta.textContent='Le graphique apparaîtra dès que les données de Global Forest Watch auront été importées.';chart();return}
  const tot=data.ha.reduce((a,b)=>a+b,0);
  st.textContent='Données à jour';
  meta.textContent=`Total ${data.ans[0]}–${data.ans[data.ans.length-1]} : ${fmt(Math.round(tot))} ha perdus. Source : ${data.src||'Global Forest Watch'}. Mis à jour le ${data.maj||''}.`;
  chart();
}
function parse(txt){
  const rows=txt.trim().split(/\r?\n/).map(l=>l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(c=>c.replace(/^"|"$/g,'').trim()));
  const h=rows[0].map(x=>x.toLowerCase());
  const ti=h.findIndex(x=>/threshold|seuil/.test(x));
  const keep=r=>!(ti>=0&&r[ti]&&+r[ti]!==30);
  const m={};
  // Format large (ancien export GFW) : une colonne par annee, ex. tc_loss_ha_2001
  const wide=h.map((x,i)=>{const k=x.match(/loss.*?(19|20)(\d\d)$/);return k?[i,+(k[1]+k[2])]:null}).filter(Boolean);
  if(wide.length>=3){
    rows.slice(1).filter(keep).forEach(r=>wide.forEach(([i,y])=>{const v=+r[i];if(isFinite(v))m[y]=(m[y]||0)+v}));
  }else{
    // Format long : une colonne annee + une colonne perte en hectares
    const yi=h.findIndex(x=>/year|ann/.test(x));
    const cand=h.map((x,i)=>[x,i]).filter(([x,i])=>i!==yi&&!/year/.test(x)&&/loss|perte/.test(x)&&/ha|area|surface/.test(x));
    // seuil dans le nom de colonne (ex. treecover_loss_30__ha) : on garde 30 %
    const c=cand.find(([x])=>/(^|[^0-9])30([^0-9]|$)/.test(x))||cand.find(([x])=>!/\d/.test(x))||cand[0];
    if(yi<0||!c)throw new Error('Colonnes année et perte (ha) introuvables');
    rows.slice(1).filter(keep).forEach(r=>{const y=+r[yi],v=+r[c[1]];if(y>1990&&isFinite(v))m[y]=(m[y]||0)+v});
  }
  const ans=Object.keys(m).map(Number).filter(y=>y>1990).sort((a,b)=>a-b);
  if(!ans.length)throw new Error('Aucune ligne utilisable');
  return {ans,ha:ans.map(a=>m[a])};
}
(async()=>{
  const timer=setTimeout(()=>{if(!data)render()},10000);
  const db=await window.claude?.use?.('db');
  if(!db){
    try{const r=await fetch('donnees.json',{cache:'no-store'});if(r.ok){const d=await r.json();if(d&&d.ans&&d.ans.length)data=d}}catch(e){}
    clearTimeout(timer);render();return}
  const ref=db.doc('donnees/couvert');
  ref.onSnapshot(s=>{clearTimeout(timer);data=s.exists?s.data():null;render()},()=>{clearTimeout(timer);render()});
  const user=await window.claude?.use?.('user');
  if(user&&await user.canEdit()){
    document.getElementById('imp').hidden=false;
    const msg=document.getElementById('impMsg');
    document.getElementById('csv').addEventListener('change',async e=>{
      const f=e.target.files[0];if(!f)return;
      try{const d=parse(await f.text());const t=new Date();
        d.src='Global Forest Watch ('+f.name+')';d.maj=t.toLocaleDateString('fr-CA',{day:'numeric',month:'long',year:'numeric'});
        await ref.set(d);msg.textContent=`Importé : ${d.ans.length} années.`}
      catch(err){msg.textContent='Import impossible : '+err.message}
      e.target.value='';
    });
  }
})();
}
