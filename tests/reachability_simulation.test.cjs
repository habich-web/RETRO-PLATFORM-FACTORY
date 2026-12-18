'use strict';
const assert=require('node:assert/strict');
const {generate,simulateJumpReachability,PROFILES,THEMES,validateStage}=require('../generator.js');
let worlds=0,segments=0;
for(const profile of Object.keys(PROFILES)){
 for(const theme of Object.keys(THEMES)){
  for(let seed=0;seed<100;seed++){
   const stage=generate(seed,profile,theme);
   assert.deepEqual(validateStage(stage),{ok:true,issues:[]});
   const result=simulateJumpReachability(stage,profile);
   assert.equal(result.ok,true,profile+'/'+theme+' seed '+seed+': '+JSON.stringify(result.failures));
   assert.equal(result.checked,stage.platforms.length-1);
   worlds++;segments+=result.checked;
  }
 }
}
assert.equal(worlds,900);
assert.equal(segments,13500);
assert.equal(simulateJumpReachability(generate(1),'unknown').ok,false);
assert.equal(simulateJumpReachability(null,'precision').ok,false);
const tooWide=generate(9);
tooWide.platforms[1].x=tooWide.platforms[0].x+tooWide.platforms[0].w+500;
const failed=simulateJumpReachability(tooWide,'precision');
assert.equal(failed.ok,false,'An unreachable gap must fail the physics simulation');
assert.ok(failed.failures.length>0);
for(const profile of Object.keys(PROFILES)){
 const stage=generate(2026,profile,'twilight');
 const first=simulateJumpReachability(stage,profile);
 const second=simulateJumpReachability(stage,profile);
 assert.deepEqual(first,second,'Reachability must be deterministic');
}
console.log('PASS: '+worlds+' seeded stages and '+segments+' physics-simulated adjacent jumps across all profiles/themes');


// Invalid geometry is rejected explicitly instead of surviving NaN comparisons.
for(const mutate of [
 s=>s.platforms[1].x=NaN,
 s=>s.platforms[2].y=Infinity,
 s=>s.platforms[3].w=-1,
 s=>s.platforms[4]=null,
 s=>delete s.platforms[5],
 s=>s.length=NaN,
 s=>s.platforms[15].x=s.length+1
]){
 const s=generate(42);mutate(s);
 assert.equal(validateStage(s).ok,false);
 assert.equal(simulateJumpReachability(s,'precision').ok,false);
}
const badFinish=generate(17);badFinish.finish=NaN;
assert.equal(validateStage(badFinish).ok,false);
assert.equal(simulateJumpReachability(generate(42),'precision',{maxFrames:1e10}).ok,false);
assert.equal(simulateJumpReachability(generate(42),'__proto__').ok,false);
assert.throws(()=>generate(42,'__proto__','forest'),/Unknown profile/);
console.log('PASS: malformed ground geometry, stage bounds and excessive simulation budget fail closed');
