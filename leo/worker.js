importScripts('model.js?v=31');
self.onmessage=({data})=>{
 try{
  const {targets,c,settings,seed}=data, modes=['chemical','electric','hybrid'],results=[],trades=[];
  for(const mode of modes){self.postMessage({type:'progress',text:'Simulating '+mode+' · 200 histories…'});results.push(LEO.simulate(targets,c,settings,mode,seed,settings.deadline,200));}
  for(const d of [7,14,30,60,90,120,180]){self.postMessage({type:'progress',text:'Deadline sweep · '+d+' days…'});const x={d};for(const mode of modes)x[mode]=LEO.simulate(targets,c,settings,mode,seed,d,60).visits.median;trades.push(x);}
  const starts=[], initial=settings.start;
  function add(s,result,label){
    starts.push([(label||s.label||'RAAN shift')+' · '+s.h.toFixed(1)+' / '+s.i.toFixed(2)+'° / '+s.o.toFixed(2)+'° · '+result.poolSize+' targets',...result.assets.at(-1)]);
  }
  add(initial,results.find(r=>r.mode===settings.engine),'Selected');
  const alternatives=[{...initial,o:LEO.pos(initial.o+30)},{...initial,o:LEO.pos(initial.o+90)}];
  for(const prefix of ['STARLINK','ONEWEB','KUIPER','IRIDIUM','SENTINEL','ICEYE']){
    const t=targets.find(s=>s.name.startsWith(prefix));
    if(t)alternatives.push({label:prefix,h:t.h,i:t.i,o:t.o,u:initial.u});
  }
  for(const start of alternatives){
    self.postMessage({type:'progress',text:'Comparing starting orbits…'});
    add(start,LEO.simulate(targets,c,{...settings,start},settings.engine,seed,settings.deadline,200));
  }
  self.postMessage({type:'result',results,trades,starts});
 }catch(e){self.postMessage({type:'error',message:String(e.message||e)});}
};
