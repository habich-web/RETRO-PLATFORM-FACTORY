'use strict';
const assert=require('node:assert/strict');
const {generate,simulateMovingPlatformTransfers,simulatePlatformTransfer,PROFILES,THEMES}=require('../generator.js');
let worlds=0,transfers=0;
for(const profile of Object.keys(PROFILES)){
 for(const theme of Object.keys(THEMES)){
  for(let seed=0;seed<100;seed++){
   const stage=generate(seed,profile,theme);
   const result=simulateMovingPlatformTransfers(stage,profile);
   assert.equal(result.ok,true,profile+'/'+theme+'/'+seed+': '+JSON.stringify(result.failures));
   assert.equal(result.checked,24,'3 platforms x 4 phases x 2 directions');
   const repeated=simulateMovingPlatformTransfers(stage,profile);
   assert.deepEqual(result,repeated,'Transfer simulation must be deterministic');
   worlds++;transfers+=result.checked;
  }
 }
}
assert.equal(worlds,900);
assert.equal(transfers,21600);
const stage=generate(42);
assert.equal(simulateMovingPlatformTransfers(stage,'unknown').ok,false);
assert.equal(simulateMovingPlatformTransfers(null,'precision').ok,false);
assert.equal(simulateMovingPlatformTransfers(stage,'precision',{phases:[]}).ok,false);
const broken=generate(42);
broken.platforms[3].x=broken.length+1000;
const failed=simulateMovingPlatformTransfers(broken,'precision');
assert.equal(failed.ok,false,'A transfer to a displaced landing platform must fail');
assert.ok(failed.failures.length>0);
console.log('PASS: '+worlds+' stages, '+transfers+' moving-platform transfers (boarding/exiting at 4 motion phases)');


// Previous target-only collision incorrectly passed this obstructed route.
const from={x:0,y:200,w:100,h:20},target={x:190,y:350,w:120,h:20};
const blocker={x:100,y:275,w:290,h:20};
const clearStage={length:450,platforms:[from,target],movingPlatforms:[],skyLedges:[]};
assert.equal(simulatePlatformTransfer(clearStage,'precision',from,target).ok,true);
const obstructed={...clearStage,platforms:[from,blocker,target]};
assert.deepEqual(simulatePlatformTransfer(obstructed,'precision',from,target),
 {ok:false,frames:45,reason:'Landed on another surface'});
const invalidMotion=generate(42);invalidMotion.movingPlatforms[0].phase=NaN;
assert.equal(simulateMovingPlatformTransfers(invalidMotion,'precision').ok,false);
assert.equal(simulatePlatformTransfer(clearStage,'precision',from,target,{heroClass:'bulwark',dashFrames:13}).ok,false,
 'Simulation must not grant Bulwark the longer Strider dash');
let heroTransfers=0;
for(const heroClass of ['strider','skybound','bulwark'])
 for(const profile of Object.keys(PROFILES))for(const theme of Object.keys(THEMES)){
  const s=generate(42,profile,theme);
  const result=simulateMovingPlatformTransfers(s,profile,{heroClass});
  assert.equal(result.ok,true,heroClass+'/'+profile+'/'+theme+': '+JSON.stringify(result.failures));
  heroTransfers+=result.checked;
 }
assert.equal(heroTransfers,648);
console.log('PASS: first crossed surface blocks false transfer, invalid motion rejected, '+heroTransfers+' class-specific transfers');
