/* LEO feasibility screening only. All distances in km, angles in degrees, times in days, delta-v in m/s. */
(function(root){
'use strict';
const MU=398600.4418,R=6378.137,J2=1.08262668e-3,D=Math.PI/180,G=9.80665;
const wrap=x=>((x+180)%360+360)%360-180;
const pos=x=>((x%360)+360)%360;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const orbitN=h=>Math.sqrt(MU/Math.pow(R+h,3))*86400*180/Math.PI;
const nodal=(h,i,e=0)=>-1.5*J2*orbitN(h)*Math.pow(R/((R+h)*(1-e*e)),2)*Math.cos(i*D);
function transfer(h1,h2){
  const a=R+h1,b=R+h2,s=(a+b)/2;
  return 1000*(Math.abs(Math.sqrt(MU*(2/a-1/s))-Math.sqrt(MU/a))+Math.abs(Math.sqrt(MU/b)-Math.sqrt(MU*(2/b-1/s))));
}
const planeAngle=(i,j,o)=>Math.acos(clamp(Math.cos(i*D)*Math.cos(j*D)+Math.sin(i*D)*Math.sin(j*D)*Math.cos(o*D),-1,1))/D;
const planeDV=(h,i,j,o)=>2000*Math.sqrt(MU/(R+h))*Math.sin(planeAngle(i,j,o)*D/2);
const phaseDV=(h,phase,t)=>2*(R+h)*1000*Math.abs(wrap(phase))*D/(3*Math.max(t,0.05)*86400);
function state(s,t){return {h:s.h,i:s.i,o:pos(s.o+nodal(s.h,s.i,s.e||0)*t),u:pos(s.u+(s.n||orbitN(s.h))*t),e:s.e||0,n:s.n||orbitN(s.h)};}
function fromRow(r){return {id:r[0],name:r[1],h:r[2],i:r[3],o:r[4],u:r[5],e:r[6],age:r[7],xyz:r.slice(8,11),n:r[11]*360};}
function eligible(s){return s.h>=300&&s.h<=2000&&s.e<=0.01&&Math.abs(s.age)<=3;}
function vector(s){const o=s.o*D,u=s.u*D,i=s.i*D,a=R+s.h;return [a*(Math.cos(o)*Math.cos(u)-Math.sin(o)*Math.sin(u)*Math.cos(i)),a*(Math.sin(o)*Math.cos(u)+Math.cos(o)*Math.sin(u)*Math.cos(i)),a*Math.sin(u)*Math.sin(i)];}
function budget(c){return c.isp*G*Math.log(c.mass/(c.mass-c.fuel))-c.reserve;}
function fuelNeeded(m,dv,isp){return m*(-Math.expm1(-dv/(G*isp)));}
function burnDays(dv,m,thrust,duty){return dv*m/(thrust/1000*Math.max(.01,duty)*86400);}
function makeEngine(mode,c){
  const fc=mode==='chemical'?c.fuel:mode==='hybrid'?c.fuel*c.split:0;
  return {mode,mass:c.mass,fc,fe:c.fuel-fc,ci:c.ci,ei:c.ei,thrust:c.thrust,duty:c.duty,reserve:c.reserve};
}
function engineBudget(e){
  const dry=e.mass-e.fc-e.fe;
  const mid=e.mass-e.fe;
  return Math.max(0,G*(e.ei*Math.log(e.mass/mid)+e.ci*Math.log(mid/dry))-e.reserve);
}
function useFuel(e,transferDV,prox){
  let m=e.mass,fc=e.fc,fe=e.fe;
  const apply=(dv,chemical)=>{
    const f=fuelNeeded(m,dv,chemical?e.ci:e.ei);
    if(f> (chemical?fc:fe)+1e-8)return false;
    m-=f;if(chemical)fc-=f;else fe-=f;
    return true;
  };
  if(!apply(transferDV,e.mode==='chemical')||!apply(prox,e.mode!=='electric'))return null;
  const out={...e,mass:m,fc,fe};
  const remaining=engineBudget({...out,reserve:0});
  return remaining+1e-7<e.reserve?null:out;
}
/* Screening model: immediate circular transfers; plane change at the relevant node,
   not an optimized trajectory; phasing after plane alignment. For a J2 candidate
   the first drift orbit is taken at departure and secular differential RAAN is
   accumulated there. Residual plane mismatch and phasing must still be paid.
   Coast time excludes conservatively added low-thrust firing time. */
function plan(from,to,t,deadline,c,engine,fast=false){
  if(!(deadline>0))return null;
  const a=state(from,t),b=state(to,t),da=wrap(b.o-a.o);
  const dur=fast?[1,.65]:[1,.8,.55,.3];
  let best=null, cheapest=null;
  const test=(drift,td,tp)=>{
    if(tp<.08)return;
    const r=nodal(drift,a.i), rb=nodal(b.h,b.i,b.e);
    const residual=wrap(da+(rb-r)*td);
    const altitude=td>0?transfer(a.h,drift)+transfer(drift,b.h):transfer(a.h,b.h);
    const plane=planeDV(b.h,a.i,b.i,residual);
    // Rotate the phase approximately into the matched orbital plane.
    const relative=wrap(b.u-a.u+(b.n-orbitN(drift))*td+residual*Math.cos((a.i+b.i)*D/2));
    const phasing=phaseDV(b.h,relative,tp);
    const maneuver=(altitude+plane+phasing)*(1+c.margin);
    const total=maneuver+c.prox;
    const thrustTime=engine.mode==='chemical'?0:burnDays(maneuver,engine.mass,engine.thrust,engine.duty);
    // Direct/proximity screening: small chemical impulses and transfer arcs
    // are not explicitly timed; reserve two revolutions for node/transfer geometry.
    const elapsed=td+tp+thrustTime+0.15;
    const p={method:td>0?'J₂ drift':'Direct',altitude,plane,phasing,margin:maneuver-altitude-plane-phasing,prox:c.prox,total,maneuver,elapsed,drift,td,tp,residual,angle:planeAngle(a.i,b.i,residual),thrustTime};
    if(!cheapest||p.elapsed<cheapest.elapsed)cheapest=p;
    if(elapsed>deadline+1e-8)return;
    if(!best||p.total<best.total-1e-8||(Math.abs(p.total-best.total)<1e-8&&p.elapsed<best.elapsed))best=p;
  };
  // Use slightly less than the deadline to leave time for the transfer arc.
  for(const fraction of dur){
    const T=Math.max(.08,(deadline-.15)*fraction);
    test(b.h,0,T);
    if(!c.j2||Math.abs(da)<.1||deadline<2)continue;
    for(const f of fast?[.75]:[.6,.85]){
      const td=T*f,tp=T-td, targetRate=nodal(b.h,b.i,b.e)+da/td;
      const baseRate=nodal(a.h,a.i);
      let wanted=(targetRate/baseRate>0)?(R+a.h)*Math.pow(baseRate/targetRate,1/3.5)-R:(targetRate<baseRate?c.minDrift:c.maxDrift);
      wanted=clamp(wanted,c.minDrift,c.maxDrift);
      // Nearby candidates vary the along-track phasing and residual RAAN error.
      for(const dh of fast?[0]:[-15,0,15]) test(clamp(wanted+dh,c.minDrift,c.maxDrift),td,tp);
    }
  }
  return best;
}
function fleet(start,count){return Array.from({length:count},(_,k)=>({...start,o:pos(start.o+k*360/count),u:pos(start.u+k*137.507764)}));}
function bestFleet(f,to,t,deadline,c,e,fast=true){
  let best=null;
  for(let k=0;k<f.length;k++){
    const p=plan(f[k],to,t,deadline,c,e,fast);
    if(p&&(!best||p.total<best.total))best={...p,k};
  }return best;
}
function seeded(seed){let s=seed>>>0;return ()=>{s=(s+0x6D2B79F5)|0;let x=Math.imul(s^s>>>15,1|s);x=x+Math.imul(x^x>>>7,61|x)^x;return ((x^x>>>14)>>>0)/4294967296;};}
function quantile(a,p){const s=[...a].sort((a,b)=>a-b);return s[Math.floor((s.length-1)*p)]||0;}
function simulate(targets,c,settings,mode,seed,deadline,trials){
  const assets=Array.from({length:settings.years},()=>[0,0,0]);
  const fixed=settings.start;
  const nearby=s=>targets.filter(v=>Math.abs(v.h-s.h)<=15&&planeAngle(v.i,s.i,wrap(v.o-s.o))<=.35);
  const fixedPool=settings.demand==='local'&&fixed?nearby(fixed):targets;
  const results=[],curves=[],loss={busy:0,slow:0,fuel:0,end:0};
  const end=settings.years*365.25,interval=365.25/settings.rate;
  for(let j=0;j<trials;j++){
    const random=seeded(seed+j*31337),start=fixed||targets[Math.floor(random()*targets.length)];
    const local=settings.demand==='local';
    const pool=fixed?fixedPool:local?nearby(start):targets;
    let current=fixed||{...start,o:pos(start.o+(random()-.5)*(local?.08:12)),u:random()*360},e=makeEngine(mode,c),busy=0,visits=0,unique=new Set(),spent=0,t=0,lastSk=0,history=[];
    while(pool.length){
      t+=-Math.log(Math.max(1e-9,1-random()))*interval;
      if(t>=end)break;
      // Draw a fixed batch before any decisions, so engine modes use the same demand.
      const options=Array.from({length:settings.batch},()=>pool[Math.floor(random()*pool.length)]);
      if(t<busy){loss.busy++;continue;}
      const sk=settings.sk*(t-lastSk)/365.25;
      if(sk>0){const next=useFuel(e,sk,0);if(!next){loss.fuel++;continue;}e=next;spent+=sk;lastSk=t;}
      let selected=null, hadPlan=false;
      for(const target of options){
        if(settings.unique&&unique.has(target.id))continue;
        const p=plan(current,target,t,deadline,c,e,true);
        if(!p)continue;
        hadPlan=true;
        const next=useFuel(e,p.maneuver,p.prox);
        if(!next)continue;
        // Score primarily by delta-v, with a small time penalty.
        const score=p.total+0.2*p.elapsed;
        if(!selected||score<selected.score)selected={target,p,next,score};
      }
      if(!selected){loss[hadPlan?'fuel':'slow']++;continue;}
      const complete=t+selected.p.elapsed+settings.block;
      if(complete>end){loss.end++;continue;}
      e=selected.next;spent+=selected.p.total;current=selected.target;busy=complete;visits++;
      if(!unique.has(current.id)&&current.cost){
        const year=Math.max(0,Math.ceil(complete/365.25)-1);
        for(let k=year;k<assets.length;k++)for(let j=0;j<3;j++)assets[k][j]+=current.cost[j]/trials;
      }
      unique.add(current.id);history.push(complete);
    }
    results.push({visits,unique:unique.size,spent});
    curves.push(Array.from({length:settings.years+1},(_,k)=>history.filter(x=>x<=k*365.25).length));
  }
  const stat=key=>{const a=results.map(x=>x[key]);return {p10:quantile(a,.1),median:quantile(a,.5),p90:quantile(a,.9),mean:a.reduce((x,y)=>x+y,0)/a.length};};
  return {assets,poolSize:fixedPool.length,mode,visits:stat('visits'),unique:stat('unique'),spent:stat('spent'),loss:Object.fromEntries(Object.entries(loss).map(([k,v])=>[k,v/trials])),
    curve:Array.from({length:settings.years+1},(_,k)=>{const a=curves.map(z=>z[k]);return [quantile(a,.1),quantile(a,.5),quantile(a,.9)];})};
}
root.LEO={MU,R,D,wrap,pos,orbitN,nodal,transfer,planeAngle,planeDV,phaseDV,state,fromRow,eligible,vector,budget,fuelNeeded,burnDays,makeEngine,engineBudget,useFuel,plan,fleet,bestFleet,seeded,quantile,simulate};
if(typeof module!=='undefined')module.exports=root.LEO;
})(typeof self!=='undefined'?self:globalThis);
