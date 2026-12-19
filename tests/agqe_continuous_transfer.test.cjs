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
