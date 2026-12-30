const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib'),M=require('./model');
const catalog=JSON.parse(zlib.gunzipSync(fs.readFileSync(__dirname+'/catalog.json.gz')));
assert.equal(catalog.rows.length,11166);assert.equal(catalog.failed,0);assert.equal(new Set(catalog.rows.map(r=>r[0])).size,catalog.rows.length);
assert.ok(Math.abs(M.transfer(550,650)-54.155)<.01);
assert.ok(Math.abs(M.planeDV(550,53,53,5)-528.468)<.01);
assert.ok(Math.abs(M.phaseDV(550,90,7)-11.996)<.01);
assert.ok(Math.abs(M.nodal(550,53)+4.4892)<.0001);
const c={mass:25,fuel:3,ci:220,ei:1500,split:.3,thrust:5,duty:.5,reserve:50,prox:15,margin:.1,j2:true,minDrift:350,maxDrift:1000};
const e=M.makeEngine('chemical',c);
assert.ok(Math.abs(M.engineBudget(e)-225.796)<.01);
const a={h:550,i:53,o:0,u:0},b={h:550,i:53,o:5,u:90};
const same=M.plan(a,a,0,30,c,e);assert.equal(same.total,15);
const drift=M.plan(a,b,0,30,c,e),direct=M.plan(a,b,0,30,{...c,j2:false},e);
assert.equal(drift.method,'J₂ drift');assert.ok(drift.total<direct.total);
assert.ok(drift.elapsed<=30+1e-8);
assert.equal(M.useFuel(e,900,15),null);assert.ok(M.useFuel(e,100,15).mass<25);
const targets=catalog.rows.map(M.fromRow).filter(s=>Math.abs(s.i-53)<1.6&&M.eligible(s));
console.log('Catalog:',catalog.rows.length,'eligible 53°:',targets.length);
for(const mode of ['chemical','electric','hybrid']){
 let result=M.simulate(targets,c,{years:3,rate:24,block:1,sk:10,batch:5,unique:false},mode,20261230,30,200);
 console.log(mode,result.visits,result.unique,result.loss);
 assert.equal(result.curve.length,4);assert.ok(result.visits.median>=0);
}
console.log('All tests passed.');
