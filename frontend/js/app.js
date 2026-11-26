/* VitalSense frontend (vanilla JS). Talks to the backend REST API in /backend.
   Sections: constants -> API client -> analytics helpers -> charts -> views -> event binding. */
const $=s=>document.querySelector(s);
const M={hr:{n:'Heart rate',u:'bpm',lo:50,hi:110,a:[20,250],s:1},sys:{n:'Systolic BP',u:'mmHg',lo:90,hi:140,a:[60,250],s:1},dia:{n:'Diastolic BP',u:'mmHg',lo:60,hi:90,a:[30,150],s:1},glu:{n:'Blood glucose',u:'mg/dL',lo:70,hi:140,a:[30,600],s:1},spo2:{n:'SpO₂',u:'%',lo:94,hi:100,a:[50,100],s:1},temp:{n:'Temperature',u:'°C',lo:35.5,hi:38,a:[30,43],s:.1},sleep:{n:'Sleep',u:'h',lo:6,hi:10,a:[0,24],s:.1},steps:{n:'Steps',u:'steps',lo:3000,hi:40000,a:[0,100000],s:1}};
const K=Object.keys(M);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const API=(location.port==='5000'?'':'http://localhost:5000')+'/api';
let mem={};
const ls={get(k){try{return localStorage.getItem(k)}catch(e){return mem[k]??null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){mem[k]=v}}};
let ME=null,A=null,me=!!ls.get('vs_token'),tab='dash',metric='hr',authMode='login';
const U=()=>ME;
async function api(path,method='GET',body){
  const h={'Content-Type':'application/json'},t=ls.get('vs_token');if(t)h.Authorization='Bearer '+t;
  let r;try{r=await fetch(API+path,{method,headers:h,body:body?JSON.stringify(body):undefined})}
  catch(e){throw new Error('Cannot reach the server. Start the backend with "npm start" in the backend folder.')}
  const d=await r.json().catch(()=>({}));
  if(r.status===401&&t&&!path.startsWith('/auth')){logout();throw new Error('Session expired. Please sign in again.')}
  if(!r.ok)throw new Error(d.error||'Request failed');return d}
function logout(){ls.set('vs_token','');me=false;ME=A=null;render()}
async function load(){const[m,a]=await Promise.all([api('/me'),api('/analysis')]);ME=m;A=a;me=true;render()}
/* AI results (anomalies, risk, insights, critical) are computed by the backend: backend/src/ai.js */
const anomalies=m=>(A&&A.anomalies[m])||[];
const risk=()=>A.risk,critical=()=>A.critical,insights=()=>A.insights;
function toast(m){const t=document.createElement('div');t.className='toast';t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),2200)}

/* ---------- AI / analytics ---------- */
const series=(m,days)=>{const from=days?Date.now()-days*864e5:0;return U().readings.filter(r=>r[m]!=null&&r.t>=from).sort((a,b)=>a.t-b.t).map(r=>({t:r.t,v:r[m]}))};
const med=a=>{const s=[...a].sort((x,y)=>x-y),h=s.length>>1;return s.length%2?s[h]:(s[h-1]+s[h])/2};
function trend(m){const s=series(m,14);if(s.length<4)return null;const n=s.length,x=s.map(p=>(p.t-s[0].t)/864e5),y=s.map(p=>p.v),mx=x.reduce((a,b)=>a+b)/n,my=y.reduce((a,b)=>a+b)/n;const den=x.reduce((a,b)=>a+(b-mx)**2,0)||1,sl=x.reduce((a,b,i)=>a+(b-mx)*(y[i]-my),0)/den;const ch=sl*(x[n-1]||1)/(Math.abs(my)||1);return{slope:sl,pct:ch*100,dir:Math.abs(ch)<.05?'stable':ch>0?'rising':'falling',avg:my}}
const status=(m,v)=>{const t=U().th[m];if(v<t.lo)return v<t.lo-(t.hi-t.lo)*.15?'bad':'warn';if(v>t.hi)return v>t.hi+(t.hi-t.lo)*.15?'bad':'warn';return'ok'};
const latest=m=>{const s=series(m);return s[s.length-1]};
const bmi=()=>{const p=U().p;return p.w&&p.h?p.w/((p.h/100)**2):null};
function alerts(){const out=[];series('hr').length;K.forEach(m=>{series(m,14).forEach(p=>{const st=status(m,p.v);if(st!=='ok')out.push({t:p.t,m,v:p.v,st,txt:`${M[m].n} ${p.v} ${M[m].u} is ${p.v<U().th[m].lo?'below':'above'} the ${U().th[m].lo}–${U().th[m].hi} range`})})});return out.sort((a,b)=>b.t-a.t)}

/* ---------- charts ---------- */
function chart(m){const s=series(m,60);if(s.length<2)return'<p class="disc">Add at least two readings of this type to see a chart.</p>';const W=640,H=230,P={l:42,r:12,t:12,b:26},t=U().th[m];const vs=s.map(p=>p.v).concat([t.lo,t.hi]);let lo=Math.min(...vs),hi=Math.max(...vs);const pad=(hi-lo)*.1||1;lo-=pad;hi+=pad;const t0=s[0].t,t1=s[s.length-1].t||t0+1;const X=t=>P.l+(t-t0)/((t1-t0)||1)*(W-P.l-P.r),Y=v=>H-P.b-(v-lo)/(hi-lo)*(H-P.t-P.b);const an=new Set(anomalies(m).map(a=>a.t));
let g=`<rect x="${P.l}" y="${Y(t.hi)}" width="${W-P.l-P.r}" height="${Math.max(0,Y(t.lo)-Y(t.hi))}" fill="var(--band)"/>`;
for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4;g+=`<line x1="${P.l}" x2="${W-P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l-6}" y="${Y(v)+4}" text-anchor="end">${v>=100?Math.round(v):v.toFixed(1)}</text>`}
g+=`<polyline fill="none" stroke="var(--pri)" stroke-width="2.2" points="${s.map(p=>X(p.t)+','+Y(p.v)).join(' ')}"/>`;
s.forEach(p=>{const bad=an.has(p.t),st=status(m,p.v);g+=`<circle cx="${X(p.t)}" cy="${Y(p.v)}" r="${bad?6:3.5}" fill="${bad?'var(--bad)':st==='ok'?'var(--pri)':'var(--warn)'}"><title>${new Date(p.t).toLocaleString()}: ${p.v} ${M[m].u}${bad?' (unusual for you)':''}</title></circle>`});
const fd=t=>new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'short'});g+=`<text x="${P.l}" y="${H-6}">${fd(t0)}</text><text x="${W-P.r}" y="${H-6}" text-anchor="end">${fd(t1)}</text>`;
return`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${M[m].n} trend chart">${g}</svg><p class="disc"><span class="dot" style="background:var(--pri)"></span>Normal · <span class="dot" style="background:var(--warn)"></span>Outside range · <span class="dot" style="background:var(--bad)"></span>Unusual for you · shaded band = your range</p>`}

/* ---------- views ---------- */
const fmt=t=>new Date(t).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
function authView(){const reg=authMode==='reg';return`<main class="auth"><div><div class="brand">VitalSense</div><h1>Your health numbers, finally in one place.</h1><p>Log heart rate, blood pressure, glucose, SpO₂, temperature, sleep and steps. VitalSense learns what is normal for you, flags readings that stand out and turns your history into simple wellness insights.</p><p class="disc">For awareness only. It does not diagnose conditions or replace a doctor. Your data is stored securely on the server.</p></div>
<form class="card" id="af"><h2>${reg?'Create your account':'Welcome back'}</h2><div class="f" style="grid-template-columns:1fr">
${reg?`<div><label>Full name</label><input name="name" required></div>`:''}<div><label>Email</label><input name="email" type="email" required autocomplete="username"></div><div><label>Password (min 6 characters)</label><input name="pw" type="password" minlength="6" required autocomplete="${reg?'new-password':'current-password'}"></div>
${reg?`<div class="f"><div><label>Age</label><input name="age" type="number" min="1" max="120" required></div><div><label>Gender</label><select name="g"><option>Female</option><option>Male</option><option>Other</option></select></div><div><label>Height (cm)</label><input name="h" type="number" min="50" max="250" required></div><div><label>Weight (kg)</label><input name="w" type="number" min="10" max="400" step=".1" required></div></div>`:''}
</div><p class="bad" id="er" role="alert"></p><div class="row"><button class="btn">${reg?'Create account':'Sign in'}</button><button type="button" class="btn g" id="sw">${reg?'I already have an account':'Create an account'}</button></div></form></main>`}

function dash(){const r=risk(),cr=critical();let h='';if(cr.length)h+=`<div class="banner" role="alert"><b>Please seek medical attention.</b> ${cr.join('; ')}. If you feel unwell, contact a doctor or emergency services now.</div>`;
h+=`<div class="grid">`+K.map(m=>{const l=latest(m),st=l?status(m,l.v):null;return`<button class="stat ${m===metric?'sel':''}" data-m="${m}"><small>${M[m].n}</small><b>${l?l.v:'–'} <small>${l?M[m].u:''}</small></b>${l?`<small class="${st}"><span class="dot" style="background:var(--${st})"></span>${st==='ok'?'In range':st==='warn'?'Slightly off':'Needs attention'} · ${fmt(l.t)}</small>`:'<small>No data yet</small>'}</button>`}).join('')+`</div>`;
h+=`<div class="card" style="margin-top:1rem"><h2>${M[metric].n} trend</h2>${chart(metric)}</div>`;
h+=`<div class="card"><h2>Health risk indicator</h2>`+(U().readings.length?`<div class="row" style="gap:1.5rem"><div><div class="risk ${r.cls}">${r.score}<small style="font-size:1rem">/100</small></div><b class="${r.cls}">${r.cat}</b></div><div style="flex:1;min-width:220px">${r.f.length?r.f.slice(0,4).map(f=>`<div style="margin-bottom:.5rem"><small>${esc(f[0])}</small><div class="bar"><i style="width:${Math.min(100,f[1]*80)}%;background:var(--${r.cls})"></i></div></div>`).join(''):'<p>All recent readings are within your ranges.</p>'}</div></div><p class="disc">Score combines out-of-range readings, readings unusual for your own baseline, BMI and age. It is an awareness indicator, not a diagnosis.</p>`:`<p>Add your first reading to see your risk indicator.</p>`)+`</div>`;
if(!U().readings.length)h=`<div class="card"><h2>Let’s get started</h2><p>Log your first reading, or load 30 days of sample data to explore the dashboard.</p><div class="row"><button class="btn" data-go="add">Add a reading</button><button class="btn g" id="demo">Load sample data</button></div></div>`+h;return h}

function add(){return`<form class="card" id="rf"><h2>Add a reading</h2><p class="disc">Fill in any values you have. Leave the rest empty.</p><div class="f"><div><label>Date and time</label><input type="datetime-local" name="t" required value="${new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16)}"></div>${K.map(m=>`<div><label>${M[m].n} (${M[m].u})</label><input name="${m}" type="number" step="${M[m].s}" min="${M[m].a[0]}" max="${M[m].a[1]}"></div>`).join('')}</div><p class="bad" id="er"></p><button class="btn">Save reading</button></form>`}

function history(){const rs=[...U().readings].sort((a,b)=>b.t-a.t);if(!rs.length)return'<div class="card"><p>No readings yet. Add one to build your history.</p></div>';return`<div class="card"><h2>History</h2><div class="tw"><table><tr><th>When</th>${K.map(m=>`<th>${M[m].n}</th>`).join('')}<th></th></tr>${rs.map(r=>`<tr><td>${fmt(r.t)}</td>${K.map(m=>`<td>${r[m]!=null?`<span class="${status(m,r[m])}">${r[m]}</span>`:'–'}</td>`).join('')}<td><button class="btn g" data-del="${r.id}" aria-label="Delete reading">Delete</button></td></tr>`).join('')}</table></div></div>`}

function insightsV(){const ins=insights(),an=K.flatMap(m=>anomalies(m).map(a=>({...a,m}))).sort((a,b)=>b.t-a.t).slice(0,8);return`<div class="card"><h2>Unusual readings for you</h2>${an.length?`<ul>${an.map(a=>`<li>${fmt(a.t)}: ${M[a.m].n} <b>${a.v} ${M[a.m].u}</b> versus your usual ~${a.base.toFixed(1)} (${Math.abs(a.z).toFixed(1)} deviations ${a.z>0?'above':'below'})</li>`).join('')}</ul>`:'<p>No unusual patterns detected. After about 5 readings per metric, VitalSense compares each new reading with your personal baseline.</p>'}<p class="disc">Method: robust anomaly detection (median and MAD) over a rolling 30-reading window, computed on your device.</p></div><div class="card"><h2>Personalised wellness suggestions</h2><ul>${ins.map(i=>`<li>${esc(i)}</li>`).join('')}</ul><p class="disc">General wellness guidance only. Talk to a qualified professional about medical decisions.</p></div>`}

function alertsV(){const a=alerts(),t=U().th;return`<div class="card"><h2>Alerts (last 14 days)</h2>${a.length?`<ul>${a.slice(0,25).map(x=>`<li class="${x.st}"><b>${fmt(x.t)}</b> <span style="color:var(--ink)">${x.txt}</span></li>`).join('')}</ul>`:'<p>No alerts. Everything is within your thresholds.</p>'}</div><form class="card" id="tf"><h2>Alert thresholds</h2><p class="disc">Defaults follow common adult ranges. Adjust them with your doctor’s guidance.</p><div class="f">${K.map(m=>`<div><label>${M[m].n} min – max (${M[m].u})</label><div class="row" style="flex-wrap:nowrap"><input name="${m}lo" type="number" step="any" value="${t[m].lo}"><input name="${m}hi" type="number" step="any" value="${t[m].hi}"></div></div>`).join('')}</div><div class="row" style="margin-top:1rem"><button class="btn">Save thresholds</button><button type="button" class="btn g" id="rt">Reset to defaults</button></div></form>`}

function reportV(){const r=risk(),days=30;const rows=K.map(m=>{const s=series(m,days);if(!s.length)return null;const v=s.map(p=>p.v),tr=trend(m);return{m,n:v.length,avg:v.reduce((a,b)=>a+b)/v.length,min:Math.min(...v),max:Math.max(...v),out:v.filter(x=>status(m,x)!=='ok').length,tr:tr?tr.dir:'–'}}).filter(Boolean);const p=U().p,b=bmi();
return`<div class="card"><div class="row noprint" style="justify-content:space-between"><h2>Health report · last ${days} days</h2><div class="row"><button class="btn" id="pr">Print / save as PDF</button><button class="btn g" id="csv">Copy CSV</button></div></div><p><b>${esc(p.name)}</b> · Age ${p.age} · ${esc(p.g)} · ${p.h} cm · ${p.w} kg${b?` · BMI ${b.toFixed(1)}`:''}<br><small class="disc">Generated ${new Date().toLocaleString()}</small></p>${rows.length?`<div class="tw"><table><tr><th>Metric</th><th>Readings</th><th>Average</th><th>Min</th><th>Max</th><th>Out of range</th><th>Trend</th></tr>${rows.map(x=>`<tr><td>${M[x.m].n} (${M[x.m].u})</td><td>${x.n}</td><td>${x.avg.toFixed(1)}</td><td>${x.min}</td><td>${x.max}</td><td class="${x.out?'warn':'ok'}">${x.out}</td><td>${x.tr}</td></tr>`).join('')}</table></div><p>Risk indicator: <b class="${r.cls}">${r.cat} (${r.score}/100)</b></p>${r.f.length?`<ul>${r.f.map(f=>`<li>${esc(f[0])}</li>`).join('')}</ul>`:''}`:'<p>No readings in this period.</p>'}<p class="disc">This report supports a conversation with a healthcare professional. It is not a medical diagnosis.</p></div>`}

function profileV(){const p=U().p;return`<form class="card" id="pf"><h2>Profile</h2><div class="f"><div><label>Name</label><input name="name" value="${esc(p.name)}" required></div><div><label>Age</label><input name="age" type="number" min="1" max="120" value="${p.age}" required></div><div><label>Gender</label><select name="g">${['Female','Male','Other'].map(g=>`<option ${g===p.g?'selected':''}>${g}</option>`).join('')}</select></div><div><label>Height (cm)</label><input name="h" type="number" value="${p.h}" required></div><div><label>Weight (kg)</label><input name="w" type="number" step=".1" value="${p.w}" required></div></div><div class="row" style="margin-top:1rem"><button class="btn">Save profile</button></div></form><div class="card"><h2>Your data</h2><p class="disc">Your data is stored in the backend database and protected by your login.</p><button class="btn g" id="wipe">Delete my account and data</button></div>`}

const TABS=[['dash','Dashboard'],['add','Add reading'],['hist','History'],['ins','Insights'],['alr','Alerts'],['rep','Report'],['pro','Profile']];
function render(){const a=$('#app');if(!me){a.innerHTML=authView();bindAuth();return}
const V={dash,add,hist:history,ins:insightsV,alr:alertsV,rep:reportV,pro:profileV}[tab]();
a.innerHTML=`<header><span class="brand">VitalSense</span><nav>${TABS.map(([k,l])=>`<button class="${k===tab?'on':''}" data-t="${k}">${l}</button>`).join('')}</nav><span class="row noprint"><small>${esc(U().p.name)}</small><button class="btn g" id="lo">Sign out</button></span></header><main>${V}<p class="disc">VitalSense supports health awareness and does not replace professional medical advice.</p></main>`;bind()}

function bindAuth(){const f=$('#af');$('#sw').onclick=()=>{authMode=authMode==='reg'?'login':'reg';render()};
f.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(f)),er=$('#er');er.textContent='';
try{const r=await api(authMode==='reg'?'/auth/register':'/auth/login','POST',{...d,email:d.email.trim().toLowerCase()});ls.set('vs_token',r.token);tab='dash';await load()}catch(x){er.textContent=x.message}}}

const run=fn=>async(...a)=>{try{await fn(...a)}catch(x){toast(x.message)}};
function bind(){
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{tab=b.dataset.t;render();scrollTo(0,0)});
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{tab=b.dataset.go;render()});
document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{metric=b.dataset.m;render()});
$('#lo')&&($('#lo').onclick=logout);
const dm=$('#demo');if(dm)dm.onclick=run(async()=>{await api('/demo','POST');toast('Sample data loaded');await load()});
const rf=$('#rf');if(rf)rf.onsubmit=run(async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(rf)),body={t:new Date(d.t).getTime()};K.forEach(m=>{if(d[m]!=='')body[m]=+d[m]});
 try{await api('/readings','POST',body)}catch(x){$('#er').textContent=x.message;return}toast('Reading saved');tab='dash';await load()});
document.querySelectorAll('[data-del]').forEach(b=>b.onclick=run(async()=>{if(confirm('Delete this reading?')){await api('/readings/'+b.dataset.del,'DELETE');await load()}}));
const tf=$('#tf');if(tf){tf.onsubmit=run(async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(tf)),th={};
 for(const m of K){const lo=+d[m+'lo'],hi=+d[m+'hi'];if(!(lo<hi)){toast(`${M[m].n}: min must be below max`);return}th[m]={lo,hi}}
 await api('/thresholds','PUT',th);toast('Thresholds saved');await load()});
 $('#rt').onclick=run(async()=>{await api('/thresholds','PUT',{reset:true});await load()})}
const pf=$('#pf');if(pf)pf.onsubmit=run(async e=>{e.preventDefault();await api('/profile','PUT',Object.fromEntries(new FormData(pf)));toast('Profile saved');await load()});
const w=$('#wipe');if(w)w.onclick=run(async()=>{if(confirm('Delete your account and all readings? This cannot be undone.')){await api('/account','DELETE');logout()}});
const pr=$('#pr');if(pr)pr.onclick=()=>{try{window.print()}catch(e){toast('Printing is not available here')}};
const cv=$('#csv');if(cv)cv.onclick=async()=>{const rs=[...U().readings].sort((a,b)=>a.t-b.t);const t=['time',...K].join(',')+'\n'+rs.map(r=>[new Date(r.t).toISOString(),...K.map(m=>r[m]??'')].join(',')).join('\n');try{await navigator.clipboard.writeText(t);toast('CSV copied to clipboard')}catch(e){toast('Copy is not available in this browser')}}}

/* ---------- start ---------- */
if(me){me=false;render();load().catch(x=>{toast(x.message)})}else render();
