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
