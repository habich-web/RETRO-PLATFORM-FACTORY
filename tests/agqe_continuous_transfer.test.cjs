const assert=require('node:assert/strict');
const {generate,simulatePlatformTransfer}=require('../generator.js');
let baseline=0,continuous=0,attempted=0;
for(let seed=1;seed<=32;seed++){
 const stage=generate(seed);
 for(let i=1;i<stage.platforms.length;i++){
  const run=options=>{const s=structuredClone(stage);return simulatePlatformTransfer(s,s.profile,s.platforms[i-1],s.platforms[i],options);};
  const old=run({maxFrames:300}),next=run({maxFrames:300,skyHops:4});
  assert.deepEqual(run({maxFrames:300,skyHops:0}),old);
  assert.deepEqual(run({maxFrames:300,skyHops:4}),next);
  if(old.ok)assert.deepEqual(next,old);
  attempted++;baseline+=Number(old.ok);continuous+=Number(next.ok);
 }
}
console.log('AGQE continuous transfer',JSON.stringify({attempted,baseline,continuous}));

let combined=0,direct=0,sky=0;const recovered=[],unresolved=[];
for(let seed=1;seed<=32;seed++){
 const stage=generate(seed);
 for(let i=1;i<stage.platforms.length;i++){
  const run=options=>{const s=structuredClone(stage);return simulatePlatformTransfer(s,s.profile,s.platforms[i-1],s.platforms[i],{maxFrames:300,...options});};
  const base=run({});direct+=Number(base.ok);
  const trials=['near','center','far'].flatMap(landingAim=>[0,4,8,12].map(dashFrames=>({landingAim,dashFrames})));
  const independent=base.ok||trials.some(o=>run(o).ok);
  const continuous=independent||trials.some(o=>run({...o,skyHops:4}).ok);
  sky+=Number(independent);combined+=Number(continuous);
  if(continuous&&!independent)recovered.push({seed,from:i-1,to:i});
  if(!continuous)unresolved.push({seed,from:i-1,to:i});
 }
}
assert.ok(combined>=479,'Matched 32-seed coverage regressed');
assert.equal(unresolved.length,480-combined);
assert.ok(combined>=sky&&sky>=direct);
console.log('AGQE continuous strategy comparison',JSON.stringify({direct,independent:sky,combined,recovered,unresolved}));

const remaining=[];
for(const {seed,from,to} of unresolved){
 const stage=generate(seed),wins=[];
 for(const landingAim of ['near','center','far'])for(const dashFrames of [1,2,3,5,6,7,9,10,11]){
  const s=structuredClone(stage);
  const result=simulatePlatformTransfer(s,s.profile,s.platforms[from],s.platforms[to],{maxFrames:300,skyHops:4,landingAim,dashFrames});
  if(result.ok)wins.push({landingAim,dashFrames,frames:result.frames});
 }
 remaining.push({seed,from,to,wins});
}
console.log('AGQE remaining route fine search',JSON.stringify(remaining));

assert.equal(combined+remaining.filter(r=>r.wins.length>0).length,480,'Full matched-seed strategy coverage regressed');
