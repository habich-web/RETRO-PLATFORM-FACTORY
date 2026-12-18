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
