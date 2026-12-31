'use strict';
const M=LEO,$=id=>document.getElementById(id),fmt=(x,n=0)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n}):'—';
const color={chemical:'#ffc16b',electric:'#65ead2',hybrid:'#a893f8'},label={chemical:'Chemical',electric:'Electric',hybrid:'Hybrid'};
let catalog=[],target=null,scope=[],eligible=[],source,view='globe',yaw=-.65,pitch=.48,zoom=1,screen=[],configTimer,seed=20261230,lastLife=null,renderedCurve=[];
const modes=['chemical','electric','hybrid'];
const family=s=>s.i>95&&s.i<100?'97':Math.abs(s.i-53)<1.6?'53':Math.abs(s.i-43)<1.6?'43':Math.abs(s.i-70)<2?'70':'other';
const familyColor=s=>({'43':'#67a8ff','53':'#939dff','70':'#85d7b4','97':'#f18cbf','other':'#d8aa6a'})[family(s)];
function val(id,fallback,min,max){const x=Number($(id).value);return Number.isFinite(x)&&$(id).value!==''?Math.min(max,Math.max(min,x)):fallback;}
function config(){
  const mass=val('mass',25,1,1000),fuel=val('fuel',3,0,mass*.95);
  const c={mass,fuel,ci:val('ci',220,50,450),ei:val('ei',1500,100,4000),thrust:val('thrust',5,.1,500),duty:val('duty',50,1,100)/100,split:val('split',30,0,100)/100,prox:val('prox',15,0,500),margin:val('margin',10,0,100)/100,reserve:val('reserve',50,0,5000),minDrift:val('minDrift',350,300,1000),maxDrift:val('maxDrift',1500,300,2000),j2:$('j2').checked};
  if(c.minDrift>c.maxDrift)c.maxDrift=c.minDrift;
  return c;
}
function start(){return {h:val('startH',475,300,2000),i:val('startI',53,0,180),o:val('startO',0,0,360),u:val('startU',0,0,360)}}
function syncScope(prefer){
  scope=catalog.filter(s=>$('scope').value==='all'||({star:/^STARLINK/.test(s.name),rest:!/^STARLINK/.test(s.name),one:/^ONEWEB/.test(s.name)})[$('scope').value]||family(s)===$('scope').value);
  eligible=scope.filter(M.eligible);
  const match=scope.find(s=>s.id===prefer)||eligible.find(s=>s.name.startsWith("STARLINK")&&Math.abs(s.h-475)<10)||eligible[0]||scope[0];
  target=match; $('targetSearch').value=''; refreshMatches(); targetInfo(); schedule();
}
function refreshMatches(){
  const q=$('targetSearch').value.trim().toLowerCase(), list=scope.filter(s=>!q||s.name.toLowerCase().includes(q)||String(s.id).includes(q)).slice(0,120);
  if(target&&!list.some(s=>s.id===target.id)&&!q)list.unshift(target);
  const select=$('matches'); select.replaceChildren();
  for(const s of list){const o=new Option(s.name+' · '+s.id+' · '+fmt(s.h)+' km'+(M.eligible(s)?'':' · catalog only'),s.id);select.add(o);if(target&&s.id===target.id)o.selected=true;}
  if(!list.length){const o=new Option('No matching satellites','');o.disabled=true;select.add(o)}
  $('matchLabel').textContent=q?'Matching targets · '+list.length+(list.length===120?'+':''):'Catalog targets · first '+list.length;
}
function targetInfo(){
 if(!target)return;
 $('targetName').textContent=target.name;
 $('info').textContent=fmt(target.h,1)+' km · i '+fmt(target.i,3)+'° · RAAN '+fmt(target.o,2)+'° · phase '+fmt(target.u,2)+'° · age '+fmt(target.age,2)+' d'+(M.eligible(target)?'':' · catalog only');
 $('catalogLink').href='https://celestrak.org/satcat/table-satcat.php?CATNR='+target.id;
 $('share').href='?sat='+target.id+'&scope='+$('scope').value;
 $('catalogStats').textContent=fmt(scope.length)+' shown · '+fmt(eligible.length)+' in planning subset · '+fmt(catalog.length)+' catalog entries';
}
function selectTarget(s){target=s; $('targetSearch').value='';refreshMatches();targetInfo();schedule();}
function schedule(){invalidate();clearTimeout(configTimer);drawOrbit();configTimer=setTimeout(update,100);}
function canvas(id){
 const el=$(id),r=el.getBoundingClientRect(),d=Math.min(window.devicePixelRatio||1,2),w=Math.max(1,r.width),h=Math.max(1,r.height);
 if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
 const g=el.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);return {g,w,h,el};
}
function drawOrbit(){
 if(!catalog.length||$('content').hidden)return;
 const {g,w,h}=canvas('orbit'),t=Number($('offset').value)/1440;
 screen=[]; $('offsetOut').textContent=t?Math.round(t*1440)+' min · mean orbit':'0 min · SGP4';
 const st=start(),fleet=M.fleet(st,+$('count').value);
 if(view==='planes'){
  const pad={l:42,r:12,t:24,b:38},X=o=>pad.l+M.pos(o)/360*(w-pad.l-pad.r),Y=u=>h-pad.b-M.pos(u)/360*(h-pad.t-pad.b);
  g.strokeStyle='#25394c';g.fillStyle='#a1b3c7';g.font='11px system-ui';
  for(let k=0;k<=360;k+=60){let x=pad.l+k/360*(w-pad.l-pad.r),y=h-pad.b-k/360*(h-pad.t-pad.b);g.beginPath();g.moveTo(x,pad.t);g.lineTo(x,h-pad.b);g.moveTo(pad.l,y);g.lineTo(w-pad.r,y);g.stroke();g.textAlign='center';g.fillText(k+'°',x,h-pad.b+15);g.textAlign='right';g.fillText(k+'°',pad.l-6,y+4)}
  g.textAlign='center';g.fillText('RAAN',w/2,h-4);g.save();g.translate(11,h/2);g.rotate(-Math.PI/2);g.fillText('Argument of latitude',0,0);g.restore();
  for(const s of scope){const q=M.state(s,t),x=X(q.o),y=Y(q.u);g.fillStyle=familyColor(s);g.globalAlpha=M.eligible(s)?.51:.18;g.fillRect(x-1,y-1,2,2);screen.push({x,y,s})}
  g.globalAlpha=1;
  for(const s of fleet){const q=M.state(s,t);diamond(g,X(q.o),Y(q.u),'#65ead2',5);}
  if(target){const q=M.state(target,t);ring(g,X(q.o),Y(q.u));}
  return;
 }
 const scale=zoom*Math.min(w,h)*.43/7400,cx=w/2,cy=h/2;
 function project(v){
   const x=v[0]*Math.cos(yaw)-v[1]*Math.sin(yaw),y=v[0]*Math.sin(yaw)+v[1]*Math.cos(yaw);
   const zz=y*Math.sin(pitch)+v[2]*Math.cos(pitch),depth=y*Math.cos(pitch)-v[2]*Math.sin(pitch);
   return [cx+x*scale,cy-zz*scale,depth];
 }
 const earth=M.R*scale;
 const pts=scope.map(s=>({s,p:project(t?M.vector(M.state(s,t)):s.xyz)}));
 const dot=(o,back)=>{
   let [x,y,z]=o.p;g.globalAlpha=(back?.23:.76)*(M.eligible(o.s)?1:.45);g.fillStyle=familyColor(o.s);g.fillRect(x-.65,y-.65,1.3,1.3);g.globalAlpha=1;
   if(!back||Math.hypot(x-cx,y-cy)>earth)screen.push({x,y,s:o.s});
 };
 for(const o of pts)if(o.p[2]<0)dot(o,true);
 let grad=g.createRadialGradient(cx-earth*.28,cy-earth*.35,earth*.1,cx,cy,earth);grad.addColorStop(0,'#1c4963');grad.addColorStop(.8,'#0e293e');grad.addColorStop(1,'#0a1a2c');
 g.fillStyle=grad;g.beginPath();g.arc(cx,cy,earth,0,2*Math.PI);g.fill();g.strokeStyle='#426580';g.stroke();
 // Earth graticule in the TEME-oriented illustrative globe.
 g.save();g.beginPath();g.arc(cx,cy,earth,0,2*Math.PI);g.clip();
 g.strokeStyle='#427293';g.globalAlpha=.37;g.lineWidth=.65;
 for(let lat=-60;lat<=60;lat+=30)drawLine(Array.from({length:121},(_,k)=>{const a=k*3*M.D,b=lat*M.D;return project([M.R*Math.cos(b)*Math.cos(a),M.R*Math.cos(b)*Math.sin(a),M.R*Math.sin(b)])}),true);
 for(let lon=0;lon<360;lon+=30)drawLine(Array.from({length:61},(_,k)=>{const a=lon*M.D,b=(-90+k*3)*M.D;return project([M.R*Math.cos(b)*Math.cos(a),M.R*Math.cos(b)*Math.sin(a),M.R*Math.sin(b)])}),true);
 g.restore();g.globalAlpha=1;
 function drawLine(points,front){g.beginPath();let drawing=false;for(let p of points){if(front&&p[2]<0){drawing=false;continue;}if(!drawing)g.moveTo(p[0],p[1]);else g.lineTo(p[0],p[1]);drawing=true;}g.stroke();}
 if(target){const q=M.state(target,t);g.strokeStyle='#ffc16b';g.lineWidth=1;g.globalAlpha=.65;drawLine(Array.from({length:181},(_,k)=>project(M.vector({...q,u:k*2}))),true);g.globalAlpha=1;}
 if(fleet.length<13){g.strokeStyle='#65ead2';g.lineWidth=.8;g.globalAlpha=.38;for(const f of fleet){const q=M.state(f,t);drawLine(Array.from({length:91},(_,k)=>project(M.vector({...q,u:k*4}))),true);}g.globalAlpha=1;}
 for(const o of pts)if(o.p[2]>=0)dot(o,false);
 for(const f of fleet){const [x,y,z]=project(M.vector(M.state(f,t)));g.globalAlpha=z>=0?1:.4;diamond(g,x,y,'#65ead2',5);g.globalAlpha=1;}
 if(target){const [x,y,z]=project(t?M.vector(M.state(target,t)):target.xyz);g.globalAlpha=z>=0?1:.5;ring(g,x,y);g.globalAlpha=1;}
 g.fillStyle='#a1b3c7';g.font='11px system-ui';g.fillText('Earth radius '+fmt(M.R)+' km',10,h-10);
}
function ring(g,x,y){g.strokeStyle='#ffc16b';g.lineWidth=1.5;g.beginPath();g.arc(x,y,7,0,Math.PI*2);g.stroke();g.beginPath();g.arc(x,y,2,0,Math.PI*2);g.fillStyle='#ffc16b';g.fill()}
function diamond(g,x,y,c,r){g.fillStyle=c;g.beginPath();g.moveTo(x,y-r);g.lineTo(x+r,y);g.lineTo(x,y+r);g.lineTo(x-r,y);g.closePath();g.fill();}
function nearest(x,y){let best=null,d=100;for(const p of screen){const q=(p.x-x)**2+(p.y-y)**2;if(q<d){best=p;d=q}}return best;}
function update(){
 if(!target)return;
 const c=config(),e=M.makeEngine($('engine').value,c),f=M.fleet(start(),+$('count').value),days=+$('days').value;
 $('daysOut').textContent=days+' days';$('countOut').textContent=f.length;
 $('budget').textContent=fmt(M.engineBudget(e),1)+' m/s';
 $('price').textContent='$'+fmt(Asset.price(target.name)[3],2)+'M · '+Asset.price(target.name)[1]+' ($'+Asset.price(target.name)[2]+'–'+Asset.price(target.name)[4]+'M)';
 const p=M.eligible(target)?M.bestFleet(f,target,0,days,c,e,false):null,after=p?M.useFuel(e,p.maneuver,p.prox):null;
 $('status').textContent=!M.eligible(target)?'Catalog only':!p?'No feasible time':after?'Within budget':'Over fuel budget';$('status').className='status '+(after?'ok':'bad');
 $('cost').textContent=p?fmt(p.total,1)+' m/s':'—';
 // Needed propellant even when larger than loaded, for both tanks combined.
 let used=NaN;if(p){const a=M.fuelNeeded(e.mass,p.maneuver,e.mode==='chemical'?e.ci:e.ei);used=a+M.fuelNeeded(e.mass-a,p.prox,e.mode==='electric'?e.ei:e.ci);}
 $('used').textContent=p?fmt(used,3)+' kg':'—';
 const bd=$('breakdown');bd.replaceChildren();
 if(p){
  const list=[['Altitude',p.altitude,'#80a6ff'],['Plane change',p.plane,'#f18cbf'],['Phasing',p.phasing,'#79d2b2'],['Corrections',p.margin,'#a1b3c7'],['Proximity',p.prox,'#ffc16b']];
  for(const [name,v,col] of list){const r=document.createElement('div');r.className='ax';const lbl=document.createElement('span');lbl.textContent=name;const bar=document.createElement('div');bar.className='bar';const i=document.createElement('i');i.style.background=col;i.style.width=(p.total?100*v/p.total:0)+'%';bar.append(i);const n=document.createElement('span');n.style.textAlign='right';n.textContent=fmt(v,1)+' m/s';r.append(lbl,bar,n);bd.append(r);}
  $('note').textContent='Inspector '+(p.k+1)+' · '+p.method+' · '+fmt(p.elapsed,1)+' d estimated arrival · '+(p.td?fmt(p.td,1)+' d at '+fmt(p.drift)+' km; ':'')+fmt(p.angle,2)+'° residual plane change · '+fmt(p.thrustTime,1)+' d transfer firing estimate.';
 }else $('note').textContent=M.eligible(target)?'Try more time, more thrust, a different starting plane or a wider drift altitude range.':'Target shown for context but excluded from the near-circular planning model.';
 $('reach').textContent='…';$('reachDenom').textContent='Screening catalog…';
 $('shared').textContent='Uses current scope, wet mass, fuel, Isp, thrust, duty, reserve, J₂ settings and cost allowances from the simulator above. Lifetime uses the first inspector orbit above. The value comparison uses the selected engine.';
 drawCurve(c,e,f);drawOrbit();
 const current=++updateVersion;
 setTimeout(()=>{if(current!==updateVersion)return;coverage(c,e,f,days,current);},20);
}
let updateVersion=0;
function coverage(c,e,f,days,ver){
 let hit=0;
 for(const s of eligible){const p=M.bestFleet(f,s,0,days,c,e,true);if(p&&M.useFuel(e,p.maneuver,p.prox))hit++;}
 if(ver!==updateVersion)return;
 $('reach').textContent=eligible.length?fmt(100*hit/eligible.length,1)+'%':'—';$('reachDenom').textContent=fmt(hit)+' / '+fmt(eligible.length)+' modeled targets';
 drawMatrix(c,e);
}
function sample(arr,n){if(arr.length<=n)return arr;const r=M.seeded(71921),copy=[...arr];for(let i=0;i<n;i++){let k=i+Math.floor(r()*(copy.length-i));[copy[i],copy[k]]=[copy[k],copy[i]];}return copy.slice(0,n);}
function drawMatrix(c,e){
 const el=$('matrix');el.replaceChildren();const durations=[7,14,30,60,120],counts=[1,2,4,8,12],ss=sample(eligible,160);
 function cell(txt){let x=document.createElement('span');x.textContent=txt;el.append(x)}
 cell('Fleet');for(const d of durations)cell(d+' d');
 for(const k of counts){cell(k+' sat'+(k>1?'s':''));const f=M.fleet(start(),k);
  for(const d of durations){let hit=0;for(const s of ss){const p=M.bestFleet(f,s,0,d,c,e,true);if(p&&M.useFuel(e,p.maneuver,p.prox))hit++;}
   const q=ss.length?hit/ss.length:0,b=document.createElement('button');b.textContent=ss.length?Math.round(q*100)+'%':'—';b.style.background='rgba(101,234,210,'+(.08+.52*q)+')';b.title=hit+' / '+ss.length+' sampled targets';b.onclick=()=>{$('count').value=k;$('days').value=d;schedule()};el.append(b);
  }
 }
 $('matrixNote').textContent='Deterministic sample: '+ss.length+' of '+eligible.length+' eligible satellites. Quick screening; not simultaneous service.';
}
function axes(id,xMin,xMax,yMax,xTicks,yLabel,xLabel){
 const {g,w,h}=canvas(id),pad={l:55,r:14,t:14,b:39};
 const X=x=>pad.l+(x-xMin)/(xMax-xMin)*(w-pad.l-pad.r),Y=y=>h-pad.b-y/yMax*(h-pad.t-pad.b);
 g.font='11px system-ui';g.strokeStyle='#25394c';g.fillStyle='#a1b3c7';
 for(let i=0;i<=4;i++){const y=yMax*i/4,py=Y(y);g.beginPath();g.moveTo(pad.l,py);g.lineTo(w-pad.r,py);g.stroke();g.textAlign='right';g.fillText(fmt(y,0),pad.l-7,py+4);}
 for(let x of xTicks){const px=X(x);g.textAlign='center';g.fillText(x,px,h-pad.b+15);}
 g.textAlign='center';g.fillText(xLabel,(w+pad.l-pad.r)/2,h-5);g.save();g.translate(10,h/2);g.rotate(-Math.PI/2);g.fillText(yLabel,0,0);g.restore();
 return {g,w,h,X,Y,pad};
}
function line(g,points,X,Y,col){g.strokeStyle=col;g.lineWidth=2;g.beginPath();let active=false;for(const q of points){if(!q||!Number.isFinite(q[1])){active=false;continue;}if(!active)g.moveTo(X(q[0]),Y(q[1]));else g.lineTo(X(q[0]),Y(q[1]));active=true;}g.stroke();}
function drawCurve(c,e,f){
 const ds=[1,3,7,14,21,30,45,60,90,120,150,180];renderedCurve=ds.map(d=>[d,M.eligible(target)?M.bestFleet(f,target,0,d,c,e,false):null]);
 const mx=Math.max(100,M.engineBudget(e),...renderedCurve.map(x=>x[1]?.total||0)),ymax=Math.ceil(mx/100)*100;
 const {g,X,Y}=axes('curve',0,180,ymax,[0,30,60,90,120,150,180],'Δv (m/s)','Deadline (days)');line(g,renderedCurve.map(([d,p])=>[d,p?.total]),X,Y,'#65ead2');
 g.setLineDash([5,4]);line(g,[[0,M.engineBudget(e)],[180,M.engineBudget(e)]],X,Y,'#ffc16b');g.setLineDash([]);
 for(const [d,p] of renderedCurve){if(!p)continue;g.fillStyle=M.useFuel(e,p.maneuver,p.prox)?'#65ead2':'#ffc16b';g.beginPath();g.arc(X(d),Y(p.total),3.7,0,2*Math.PI);g.fill();}
 $('curveNote').textContent='Dashed amber: approximate spendable Δv. Click chart to set deadline.';
}
function lifeSettings(){return{years:Math.round(val('years',3,1,10)),rate:val('rate',24,1,100),block:val('block',1,.1,30),sk:val('sk',10,0,100),batch:Math.round(val('batch',5,1,20)),unique:$('unique').checked,demand:$('demand').value,deadline:val('deadline',30,1,180),start:start(),engine:$('engine').value,value:val('value',null,0,1000),missionCost:val('missionCost',3,0,100)};}
let revision=0;
function invalidate(){revision++;lastLife=null;$('simResults').hidden=true;$('runmsg').textContent='Run to update lifetime estimates.'}
$('lf').addEventListener('input',invalidate);
async function runLife(){
 const version=revision;
 if(!eligible.length){$('runmsg').textContent='No modeled targets in scope.';return;}
 const c=config(),settings=lifeSettings(),targets=eligible.filter(s=>!/^(ISS |CSS |TIANZHOU|SHENZHOU|DRAGON|CREW-|PROGRESS|SOYUZ|CYGNUS|HTV)/.test(s.name)).map(s=>({...s,cost:settings.value===null?Asset.price(s.name).slice(2):Array(3).fill(settings.value)})),savedSeed=seed;$('run').disabled=true;$('again').disabled=true;
 $('runmsg').textContent='Running 200 histories per architecture…';
 try{
 let worker=new Worker('worker.js?v=31');const out=await new Promise((resolve,reject)=>{
  worker.onmessage=({data})=>{if(data.type==='progress')$('runmsg').textContent=data.text;else if(data.type==='result')resolve(data);else reject(new Error(data.message||'Worker failed'));};
  worker.onerror=e=>reject(new Error(e.message||'Simulation error'));
  worker.postMessage({targets,c,settings,seed:savedSeed});
 }).finally(()=>worker.terminate());
 if(version!==revision){invalidate();return} lastLife={...out,settings};drawLife();$('runmsg').textContent='Completed · seed '+savedSeed+' · '+targets.length+' eligible targets';
 }catch(err){$('runmsg').textContent='Simulation failed: '+err.message;}
 finally{$('run').disabled=false;$('again').disabled=false;}
}
function drawLife(){
 if(!lastLife)return;const {results,trades,settings}=lastLife;
 $('simResults').hidden=false;const cards=$('cards');cards.replaceChildren();
 for(const r of results){const el=document.createElement('article');el.style.borderColor=color[r.mode];const title=document.createElement('small');title.textContent=label[r.mode];const n=document.createElement('b');n.style.color=color[r.mode];n.textContent=r.visits.median+' visits';const pct=document.createElement('small');pct.textContent='80% interval '+r.visits.p10+'–'+r.visits.p90+' · median unique '+r.unique.median;const value=document.createElement('small');value.textContent='Mean unique assets: $'+Asset.num(r.assets.at(-1)[1])+'M';const cost=document.createElement('small');cost.textContent=r.visits.median?'Lifetime cost / visit: $'+fmt(settings.missionCost*1e6/r.visits.median,0):'Lifetime cost / visit: —';el.append(title,n,pct,value,cost);cards.append(el);}
 const chosen=results.find(r=>r.mode===settings.engine),a0=settings.start;
 Asset.render(false,label[settings.engine]+' · '+fmt(a0.h,2)+' km · i '+fmt(a0.i,3)+'° · RAAN '+fmt(a0.o,3)+'° · phase '+fmt(a0.u,2)+'° · '+chosen.poolSize+' candidates'+(settings.value===null?'':' · flat override $'+settings.value+'M')+(settings.demand==='local'?' · local pools vary by start. Empty pools yield zero.':' · same request batches for all starts')+' · Comparison holds phase fixed.',chosen.assets,lastLife.starts);
 const max=Math.max(4,...results.map(r=>r.visits.p90)),ymax=Math.ceil(max/4)*4;
 const a=axes('history',0,settings.years,ymax,Array.from({length:settings.years+1},(_,i)=>i),'Completed visits','Years');
 for(const r of results){const {g,X,Y}=a;g.fillStyle=color[r.mode]+'20';g.beginPath();r.curve.forEach((v,i)=>i?g.lineTo(X(i),Y(v[2])):g.moveTo(X(i),Y(v[2])));for(let i=r.curve.length-1;i>=0;i--)g.lineTo(X(i),Y(r.curve[i][0]));g.closePath();g.fill();line(g,r.curve.map((v,i)=>[i,v[1]]),X,Y,color[r.mode]);}
 const maxTrade=Math.max(4,...trades.flatMap(x=>modes.map(m=>x[m]))),q=axes('trade',0,180,Math.ceil(maxTrade/4)*4,[0,30,60,90,120,150,180],'Median visits','Deadline (days)');
 for(const m of modes)line(q.g,trades.map(x=>[x.d,x[m]]),q.X,q.Y,color[m]);
 const el=$('loss');el.replaceChildren();for(const r of results){const tr=document.createElement('tr');for(const v of [label[r.mode],fmt(r.visits.mean,1),fmt(r.loss.busy,1),fmt(r.loss.slow,1),fmt(r.loss.fuel,1),fmt(r.loss.end,1),fmt(r.spent.mean,0)+' m/s']){const td=document.createElement('td');td.textContent=v;tr.append(td)}el.append(tr)}
}
async function load(){
 try{
  const response=await fetch('active.json.gz');if(!response.ok)throw Error('catalog HTTP '+response.status);
  const buf=await response.arrayBuffer();
  let raw;if(new Uint8Array(buf)[0]===31){raw=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()}else{raw=new TextDecoder().decode(buf)}
  source=JSON.parse(raw);catalog=source.rows.map(M.fromRow);$('stamp').textContent=source.epoch.replace('T',' ').replace('Z',' UTC');
  const q=new URLSearchParams(location.search),requested=catalog.find(s=>String(s.id)===q.get('sat'));
  if(q.get('scope')&&[...$('scope').options].some(o=>o.value===q.get('scope')))$('scope').value=q.get('scope');else if(requested)$('scope').value=family(requested);
  $('loader').hidden=true;$('content').hidden=false;
  syncScope(requested?.id);
  if(target){$('startO').value=target.o.toFixed(3);$('startU').value=M.pos(target.u-90).toFixed(2);$('startI').value=target.i.toFixed(3);$('startH').value=target.h.toFixed(2);}
  schedule();
 }catch(err){$('loader').textContent='Could not load catalog: '+err.message;}
}
$('scope').onchange=()=>{syncScope();lastLife=null;$('simResults').hidden=true};
$('matches').onchange=()=>{const s=scope.find(v=>v.id===+$('matches').value);if(s){target=s;targetInfo();schedule()}};
$('targetSearch').oninput=refreshMatches;
$('targetSearch').onkeydown=ev=>{if(ev.key==='Enter'){const s=scope.find(v=>v.id===+$('matches').options[0]?.value);if(s)selectTarget(s)}};
$('random').onclick=()=>selectTarget(eligible[Math.floor(Math.random()*eligible.length)]||scope[0]);
$('near').onclick=()=>{if(!target)return;for(const [id,v] of [['startH',target.h],['startI',target.i],['startO',target.o],['startU',M.pos(target.u-16.4)]])$(id).value=v.toFixed(2);schedule()};
$('randomStart').onclick=()=>{$('startO').value=(Math.random()*360).toFixed(1);$('startU').value=(Math.random()*360).toFixed(1);schedule()};
for(const id of ['days','count','startH','startI','startO','startU','engine','mass','fuel','ci','ei','thrust','duty','split','prox','margin','reserve','minDrift','maxDrift','j2','value'])$(id).addEventListener('input',schedule);
$('offset').oninput=drawOrbit;
$('globe').onclick=()=>{view='globe';$('globe').classList.add('active');$('planes').classList.remove('active');$('viewTitle').textContent='Earth-centered · TEME snapshot';$('viewHint').textContent='Drag to rotate. Click a visible satellite or use the catalog search. Zoom with the wheel.';drawOrbit()};
$('planes').onclick=()=>{view='planes';$('planes').classList.add('active');$('globe').classList.remove('active');$('viewTitle').textContent='Orbital planes · RAAN vs. phase';$('viewHint').textContent='Vertical bands reveal orbital planes. Click a point to select a satellite.';drawOrbit()};
$('resetView').onclick=()=>{yaw=-.65;pitch=.48;zoom=1;$('offset').value=0;drawOrbit()};
const ov=$('orbit');let drag=null;
ov.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,yaw,pitch,moved:false};ov.setPointerCapture(e.pointerId)};
ov.onpointermove=e=>{const r=ov.getBoundingClientRect();if(drag&&view==='globe'){let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;if(drag.moved){yaw=drag.yaw+dx*.008;pitch=Math.max(-1.5,Math.min(1.5,drag.pitch+dy*.008));drawOrbit();$('tip').style.display='none';return}}
 const p=nearest(e.clientX-r.left,e.clientY-r.top);const tip=$('tip');if(p){tip.textContent=p.s.name+' · '+fmt(p.s.h)+' km';tip.style.left=Math.min(e.clientX-r.left+23,r.width-145)+'px';tip.style.top=(e.clientY-r.top+70)+'px';tip.style.display='block';}else tip.style.display='none';
};
ov.onpointerup=e=>{if(drag&&!drag.moved){const r=ov.getBoundingClientRect(),p=nearest(e.clientX-r.left,e.clientY-r.top);if(p)selectTarget(p.s);}drag=null};
ov.onpointercancel=()=>{drag=null};ov.onpointerleave=()=>$('tip').style.display='none';ov.addEventListener('wheel',e=>{if(view!=='globe')return;e.preventDefault();zoom=Math.max(.65,Math.min(2.5,zoom*Math.exp(-e.deltaY*.001)));drawOrbit()},{passive:false});
$('curve').onclick=e=>{const r=$('curve').getBoundingClientRect();$('days').value=Math.max(1,Math.min(180,Math.round((e.clientX-r.left-55)/(r.width-69)*180)));schedule()};
$('lf').onsubmit=e=>{e.preventDefault();runLife()};$('again').onclick=()=>{seed=(seed+1)>>>0;runLife()};
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{drawOrbit();if(target){const c=config();drawCurve(c,M.makeEngine($('engine').value,c),M.fleet(start(),+$('count').value));}if(lastLife)drawLife()},150)});
load();
