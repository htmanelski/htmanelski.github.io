importScripts('model.js');
self.onmessage=({data})=>{
 try{
  const {targets,c,settings,seed}=data, modes=['chemical','electric','hybrid'],results=[],trades=[];
  for(const mode of modes){self.postMessage({type:'progress',text:'Simulating '+mode+' · 200 histories…'});results.push(LEO.simulate(targets,c,settings,mode,seed,settings.deadline,200));}
  for(const d of [7,14,30,60,90,120,180]){self.postMessage({type:'progress',text:'Deadline sweep · '+d+' days…'});const x={d};for(const mode of modes)x[mode]=LEO.simulate(targets,c,settings,mode,seed,d,60).visits.median;trades.push(x);}
  self.postMessage({type:'result',results,trades});
 }catch(e){self.postMessage({type:'error',message:String(e.message||e)});}
};
