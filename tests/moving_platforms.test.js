'use strict';
const assert=require('node:assert/strict');
const {generate,validateStage,PROFILES,THEMES}=require('../generator.js');
for(const profile of Object.keys(PROFILES)){
 for(const theme of Object.keys(THEMES)){
  for(let seed=0;seed<100;seed++){
   const stage=generate(seed,profile,theme);
   assert.deepEqual(stage,generate(seed,profile,theme),'Seed must be deterministic');
   assert.deepEqual(validateStage(stage),{ok:true,issues:[]},'Invalid geometry seed '+seed);
   assert.equal(stage.movingPlatforms.length,3);
   for(const m of stage.movingPlatforms){
    assert.ok(m.originX-m.range>=0);
    assert.ok(m.originX+m.range+m.w<=stage.length);
   }
  }
 }
}
const bad=generate(1);bad.platforms[1].x+=200;
assert.equal(validateStage(bad).ok,false,'Invalid gaps must be detected');
// Keep all generated moving platforms inside the playable world for every profile.
for(const profile of Object.keys(PROFILES))
 for(const theme of Object.keys(THEMES))
  for(let seed=100;seed<200;seed++){
   const stage=generate(seed,profile,theme);
   for(const m of stage.movingPlatforms){
    assert.ok(m.originX-m.range>=0,'Moving platform exits left boundary');
    assert.ok(m.originX+m.range+m.w<=stage.length,'Moving platform exits right boundary');
   }
  }
for(const mutation of [
 m=>{m.originX=-10;},
 m=>{m.originX=Number.NaN;},
 m=>{m.speed=0;},
 m=>{m.range=1000;},
 m=>{m.w=Number.POSITIVE_INFINITY;}
]){
 const broken=generate(12);
 mutation(broken.movingPlatforms[0]);
 assert.equal(validateStage(broken).ok,false,'Unsafe moving-platform geometry or motion must be rejected');
}
console.log('PASS: 900 deterministic stages, moving platforms and geometry validation');
